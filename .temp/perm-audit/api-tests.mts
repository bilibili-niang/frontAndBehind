const BASE = 'http://localhost:3279/api'

const call = async (method: string, path: string, token: string | null, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) {
    headers['Authorization'] = `Basic ${token}`
    headers['Blade-Auth'] = token
  }
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, code: json?.code, success: json?.success, msg: json?.msg }
}

const report = (label: string, r: { status: number; code?: number; success?: boolean; msg?: string }) =>
  console.log(`${label.padEnd(58)} HTTP ${r.status} | code ${r.code} | success=${r.success} | ${r.msg}`)

// ===== 1. admin（user 角色）登录 =====
const login = async (u: string, p: string) => {
  const res = await fetch(`${BASE}/user/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: u, password: p }),
  })
  const json: any = await res.json()
  return json
}

const admin = await login('admin', '123456')
const adminToken = admin?.data?.token
console.log('=== admin(user角色) 登录:', admin.success ? 'OK' : admin.msg)
console.log('admin permissions:', JSON.stringify(admin?.data?.permissions?.permissions))

console.log('\n--- admin(user角色) 调用各接口 ---')
report('GET /user/list  (有 user:list)', await call('GET', '/user/list?current=1&size=5', adminToken))
report('GET /role/list  (有 role:list)', await call('GET', '/role/list', adminToken))
report('GET /permission/list (无 permission:list)', await call('GET', '/permission/list', adminToken))
report('GET /menu/list  (无 menu:list)', await call('GET', '/menu/list', adminToken))
report('POST /permission/create (无 permission:create)', await call('POST', '/permission/create', adminToken, { name: 'x:test', displayName: 'x', type: 'api', resource: 'x', action: 'test' }))
report('POST /role/create (无 role:create)', await call('POST', '/role/create', adminToken, { name: 'test-role-x', displayName: 'x' }))
report('DELETE /user/xxx (有 user:delete!)', await call('DELETE', '/user/delete?id=nonexistent', adminToken))
