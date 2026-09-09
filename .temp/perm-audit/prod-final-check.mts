// 删表后的生产终验（新代码语义）
const PROD = 'https://api.fight4beauty.com/api'
const call = async (method: string, path: string, token: string | null, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) { headers['Authorization'] = `Bearer ${token}`; headers['Blade-Auth'] = token }
  const res = await fetch(`${PROD}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, msg: json?.msg }
}
const report = (label: string, expect: string, r: any) => {
  const pass = expect === String(r.status)
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${label.padEnd(42)} 期望${expect} 实际${r.status} | ${String(r.msg).slice(0, 36)}`)
}
const login = async (u: string, p: string) => {
  const res = await fetch(`${PROD}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  return res.json()
}
const admin: any = await login('admin', '123456')
const guest: any = await login('guest', '123456')
console.log('admin 登录:', admin?.success ? `OK roles=${JSON.stringify(admin.data.roles)}` : `FAIL ${admin?.msg}`)
console.log('guest 登录:', guest?.success ? `OK roles=${JSON.stringify(guest.data.roles)}` : `FAIL ${guest?.msg}`)
const at = admin?.data?.token, gt = guest?.data?.token

report('匿名 GET /user/list', '401', await call('GET', '/user/list', null))
report('guest GET /user/list (需admin)', '403', await call('GET', '/user/list?current=1&size=1', gt))
report('admin GET /user/list', '200', await call('GET', '/user/list?current=1&size=1', at))
report('guest GET /admin/share/list (需admin)', '403', await call('GET', '/admin/share/list?current=1&size=1', gt))
report('admin GET /admin/share/list', '200', await call('GET', '/admin/share/list?current=1&size=1', at))
report('GET /menu/list (端点已删)', '404', await call('GET', '/menu/list', at))
report('GET /permission/list (端点已删)', '404', await call('GET', '/permission/list', at))
report('guest GET /permission/current', '200', await call('GET', '/permission/current', gt))
report('GET /share/list (公开C端)', '200', await call('GET', '/share/list?current=1&size=1', gt))
report('guest POST /resume/create (login即可)', '400', await call('POST', '/resume/create', gt, {}))
