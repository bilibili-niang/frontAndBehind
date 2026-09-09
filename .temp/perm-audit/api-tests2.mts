const BASE = 'http://localhost:3279/api'

const call = async (method: string, path: string, token: string | null, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) { headers['Authorization'] = `Basic ${token}`; headers['Blade-Auth'] = token }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, code: json?.code, success: json?.success, msg: json?.msg, data: json?.data }
}
const report = (label: string, r: any) =>
  console.log(`${label.padEnd(58)} HTTP ${r.status} | code ${r.code} | ${r.msg}`)

const login = async (u: string, p: string) => {
  const res = await fetch(`${BASE}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  return res.json()
}
const admin = await login('admin', '123456')
const adminToken = admin?.data?.token

console.log('--- admin(user角色) 第二轮：share/cron/seo/crawl ---')
report('GET /share/list  (无 share:manage)', await call('GET', '/share/list?current=1&size=2', adminToken))
report('GET /cron/list   (无 cron:manage)', await call('GET', '/cron/list', adminToken))
report('GET /seo/url/list (无 seo 权限)', await call('GET', '/seo/url/list', adminToken))
report('GET /pan-crawl/task/list (无相关权限)', await call('GET', '/pan-crawl/task/list?current=1&size=2', adminToken))

console.log('\n--- 匿名（无 token）---')
report('GET /user/list', await call('GET', '/user/list', null))
report('GET /permission/list', await call('GET', '/permission/list', null))
report('GET /role/list', await call('GET', '/role/list', null))
report('GET /menu/list', await call('GET', '/menu/list', null))

console.log('\n--- 清理越权创建的 test-role-x ---')
const roles = await call('GET', '/role/list', adminToken)
const bad = roles?.data?.find?.((r: any) => r.name === 'test-role-x') ?? roles?.data?.records?.find?.((r: any) => r.name === 'test-role-x')
console.log('找到 test-role-x:', bad ? bad.id : '未找到', JSON.stringify(roles?.data)?.slice(0, 200))
if (bad) report('DELETE /role/delete/:id (无 role:delete 权限)', await call('DELETE', `/role/delete/${bad.id}`, adminToken))

console.log('\n--- 注册流程：注册一个 guest 测试用户 ---')
report('POST /user/register (guest/123456)', await call('POST', '/user/register', null, { userName: 'guest', password: '123456' }))
const guestLogin: any = await login('guest', '123456')
console.log('guest 登录:', guestLogin?.success, guestLogin?.data?.permissions?.roles, JSON.stringify(guestLogin?.data?.permissions?.permissions))
const guestToken = guestLogin?.data?.token
if (!guestLogin?.success) {
  // register 需要的字段可能不同，试试 user/create
  report('POST /user/create (admin代建 guest)', await call('POST', '/user/create', adminToken, { userName: 'guest', password: '123456' }))
  const retry: any = await login('guest', '123456')
  console.log('guest 重试登录:', retry?.success)
}
