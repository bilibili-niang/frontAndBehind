// 角色制重构自测：通过局域网 IP 访问 dev 后端（192.168.x 非回环 → 不触发 dev 放行），验证真实拦截
const LAN = 'http://192.168.1.118:3279/api'

const call = async (method: string, path: string, token: string | null, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) { headers['Authorization'] = `Bearer ${token}`; headers['Blade-Auth'] = token }
  const res = await fetch(`${LAN}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, code: json?.code, msg: json?.msg }
}
const report = (label: string, expect: string, r: any) => {
  const pass = expect === String(r.status)
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${label.padEnd(46)} 期望${expect} 实际${r.status} | ${String(r.msg).slice(0, 40)}`)
}

const login = async (u: string, p: string) => {
  const res = await fetch(`${LAN}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  const json: any = await res.json()
  return json
}

const admin = await login('admin', '123456')
const guest = await login('guest', '123456')
console.log('admin 登录:', admin?.success, '| roles:', JSON.stringify(admin?.data?.roles), '| 有无 permissions 字段:', 'permissions' in (admin?.data ?? {}))
console.log('guest 登录:', guest?.success, '| roles:', JSON.stringify(guest?.data?.roles))
const at = admin?.data?.token, gt = guest?.data?.token

console.log('\n--- 匿名 ---')
report('GET /user/list (登录拦截)', '401', await call('GET', '/user/list', null))
report('GET /permission/current (登录拦截)', '401', await call('GET', '/permission/current', null))

console.log('\n--- guest（非 admin 角色）---')
report('GET /user/list (需admin)', '403', await call('GET', '/user/list?current=1&size=1', gt))
report('GET /role/list (需admin)', '403', await call('GET', '/role/list', gt))
report('GET /menu/list (端点已删)', '404', await call('GET', '/menu/list', gt))
report('GET /permission/list (端点已删)', '404', await call('GET', '/permission/list', gt))
report('GET /permission/current (login即可)', '200', await call('GET', '/permission/current', gt))
report('GET /share/list (公开C端)', '200', await call('GET', '/share/list?current=1&size=1', gt))
report('GET /share/admin/list (需admin)', '403', await call('GET', '/share/admin/list?current=1&size=1', gt))

console.log('\n--- admin（admin 角色）---')
report('GET /user/list', '200', await call('GET', '/user/list?current=1&size=1', at))
report('GET /role/list', '200', await call('GET', '/role/list', at))
report('GET /permission/current 返回roles', '200', await call('GET', '/permission/current', at))
report('GET /tool/illegal-request/list (需admin)', '200', await call('GET', '/tool/illegal-request/list?current=1&size=1', at))
