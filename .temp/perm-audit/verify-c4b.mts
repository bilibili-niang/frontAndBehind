const LAN = 'http://192.168.1.118:3279/api'
const login = async (u: string, p: string) => {
  const res = await fetch(`${LAN}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  return res.json()
}
const call = async (method: string, path: string, token: string | null) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) { headers['Authorization'] = `Bearer ${token}`; headers['Blade-Auth'] = token }
  const res = await fetch(`${LAN}${path}`, { method, headers })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, msg: json?.msg }
}
const admin: any = await login('admin', '123456')
const guest: any = await login('guest', '123456')
for (const [label, path, token, expect] of [
  ['guest GET /admin/share/list (需admin)', '/admin/share/list?current=1&size=1', guest.data.token, '403'],
  ['admin GET /admin/share/list', '/admin/share/list?current=1&size=1', admin.data.token, '200'],
  ['guest POST /resume (login即可, 无权→401/其他)', '/resume/create', guest.data.token, 'any'],
] as const) {
  const method = path.includes('resume/create') ? 'POST' : 'GET'
  const r = await call(method, path, token)
  const pass = expect === 'any' ? r.status !== 403 : expect === String(r.status)
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${label.padEnd(44)} 期望${expect} 实际${r.status} | ${String(r.msg).slice(0, 36)}`)
}
