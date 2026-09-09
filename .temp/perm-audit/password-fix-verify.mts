import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')

const DEV = 'http://localhost:3279/api'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
await sleep(3000) // 等 nodemon 重载

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USERNAME ?? 'root', password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})

// 1. 扫存量明文（既非 $2 bcrypt 也非 32 位 md5 视为明文）
const [rows] = await conn.query(`SELECT userName, LEFT(password, 12) AS pwdHead, LENGTH(password) AS len FROM user`)
console.log('[存量密码格式]')
for (const r of rows as any[]) console.log(`  ${r.userName.padEnd(10)} len=${String(r.len).padEnd(3)} head=${r.pwdHead}`)
const plain = (rows as any[]).filter(r => !String(r.pwdHead).startsWith('$2') && r.len !== 32)
console.log('[明文行]', plain.length === 0 ? '无' : JSON.stringify(plain.map(r => r.userName)))

// 2. 走 API 建测试号 → 验库 → 登录 → 删号
const login = async (u: string, p: string) => {
  const res = await fetch(`${DEV}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  return res.json()
}
const admin: any = await login('admin', '123456')
const res = await fetch(`${DEV}/user/create`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}`, 'Blade-Auth': admin.data.token },
  body: JSON.stringify({ userName: 'pwdtest', password: 'Test12345' }),
})
const created: any = await res.json()
console.log('\n[建号] /user/create:', created?.success, created?.msg)
const [[row]] = await conn.query(`SELECT password FROM user WHERE userName='pwdtest'`)
console.log('[验库] 存储格式:', String(row.password).slice(0, 7) + '…', '| 是bcrypt:', String(row.password).startsWith('$2'))
const l1: any = await login('pwdtest', 'Test12345')
console.log('[登录] 正确密码:', l1?.success ? 'OK（修复前这里必失败）' : `FAIL ${l1?.msg}`)
const l2: any = await login('pwdtest', 'wrong')
console.log('[登录] 错误密码:', l2?.success === false ? '正确拒绝' : '异常')
await conn.query(`DELETE FROM user_roles WHERE userId=(SELECT id FROM (SELECT id FROM user WHERE userName='pwdtest') t)`)
await conn.query(`DELETE FROM user WHERE userName='pwdtest'`)
console.log('[清理] 测试号已删')
await conn.end()
