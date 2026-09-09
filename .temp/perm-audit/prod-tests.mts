import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')

// ===== 1. 修正 guest 密码为 md5（与登录校验兼容），幂等 =====
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USERNAME ?? 'root',
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})
const md5Pwd = 'e10adc3949ba59abbe56e057f20f883e' // md5('123456')
await conn.query(`UPDATE user SET password = ? WHERE userName = 'guest' AND password NOT LIKE '$2b$%' AND password <> ?`, [md5Pwd, md5Pwd])
console.log('[fix] guest 密码已置为 md5(123456)')
await conn.end()

// ===== 2. dev API 给 guest 分配 guest 角色 =====
const DEV = 'http://localhost:3279/api'
const PROD = 'https://api.fight4beauty.com/api'

const call = async (base: string, method: string, path: string, token: string | null, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) { headers['Authorization'] = `Basic ${token}`; headers['Blade-Auth'] = token }
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, code: json?.code, success: json?.success, msg: json?.msg }
}
const report = (label: string, r: any) =>
  console.log(`${label.padEnd(56)} HTTP ${r.status} | code ${r.code} | ${r.msg}`)

const login = async (base: string, u: string, p: string) => {
  const res = await fetch(`${base}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  return res.json()
}

const devAdmin: any = await login(DEV, 'admin', '123456')
const guestRoleId = 'ab1f1566fced4bf6a2d676919a1931b5'
const guestUserRes: any = await fetch(`${DEV}/user/list?current=1&size=50`, { headers: { Authorization: `Basic ${devAdmin.data.token}`, 'Blade-Auth': devAdmin.data.token } }).then(r => r.json())
const guestUser = guestUserRes?.data?.records?.find((u: any) => u.userName === 'guest')
console.log('[fix] guest 用户 id:', guestUser?.id)
if (guestUser) {
  report('[fix] PUT /user/role/:id 分配 guest 角色', await call(DEV, 'PUT', `/user/role/${guestUser.id}`, devAdmin.data.token, { roleId: guestRoleId }))
}

// ===== 3. guest 登录（dev 登录接口无放行，可真实验证密码）=====
const guest: any = await login(DEV, 'guest', '123456')
console.log('\n[guest 登录]', guest?.success ? 'OK' : guest?.msg)
console.log('[guest roles]', JSON.stringify(guest?.data?.permissions?.roles))
console.log('[guest permissions]', JSON.stringify(guest?.data?.permissions?.permissions))
const guestToken = guest?.data?.token

// ===== 4. 生产 API 实测（只读）=====
console.log('\n===== 生产 API（production，无 dev 放行）=====')
report('匿名 GET /permission/list', await call(PROD, 'GET', '/permission/list', null))
report('匿名 GET /user/list', await call(PROD, 'GET', '/user/list', null))
report('匿名 GET /role/list', await call(PROD, 'GET', '/role/list', null))
report('匿名 GET /menu/list', await call(PROD, 'GET', '/menu/list', null))

const prodAdmin: any = await login(PROD, 'admin', '123456')
console.log('\n[prod admin 登录]', prodAdmin?.success ? 'OK' : `${prodAdmin?.msg}`)
if (prodAdmin?.success) {
  const t = prodAdmin.data.token
  report('admin(无permission:list) GET /permission/list', await call(PROD, 'GET', '/permission/list', t))
  report('admin(有role:list) GET /role/list [对照组]', await call(PROD, 'GET', '/role/list', t))
  report('admin(无menu:list) GET /menu/list', await call(PROD, 'GET', '/menu/list', t))
  report('admin(无user:create) GET /user/list [只读]', await call(PROD, 'GET', '/user/list?current=1&size=1', t))
}

if (guestToken) {
  const prodGuest: any = await login(PROD, 'guest', '123456')
  console.log('\n[prod guest 登录]', prodGuest?.success ? 'OK' : prodGuest?.msg)
  if (prodGuest?.success) {
    const gt = prodGuest.data.token
    report('guest(有user:list) GET /user/list [对照组]', await call(PROD, 'GET', '/user/list?current=1&size=1', gt))
    report('guest(无menu:list) GET /menu/list', await call(PROD, 'GET', '/menu/list', gt))
    report('guest(无permission:list) GET /permission/list', await call(PROD, 'GET', '/permission/list', gt))
    report('guest(有role:list) GET /role/list', await call(PROD, 'GET', '/role/list', gt))
  }
}
