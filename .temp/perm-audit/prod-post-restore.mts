const PROD = 'https://api.fight4beauty.com/api'
const call = async (method: string, path: string, token: string | null) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) { headers['Authorization'] = `Bearer ${token}`; headers['Blade-Auth'] = token }
  const res = await fetch(`${PROD}${path}`, { method, headers })
  let json: any = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, msg: json?.msg }
}
const login = async (u: string, p: string) => {
  const res = await fetch(`${PROD}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: u, password: p }) })
  return res.json()
}
const admin: any = await login('admin', '123456')
console.log('[prod] admin 登录:', admin?.success ? `OK roles=${JSON.stringify(admin?.data?.roles ?? admin?.data?.permissions?.roles)}` : `FAIL ${admin?.msg}`)
if (admin?.success) {
  const t = admin.data.token
  console.log('[prod] admin GET /menu/list (旧代码需menu:list):', JSON.stringify(await call('GET', '/menu/list', t)))
  console.log('[prod] admin GET /permission/current:', JSON.stringify(await call('GET', '/permission/current', t)))
}
const guest: any = await login('guest', '123456')
console.log('[prod] guest 登录:', guest?.success ? 'OK' : `FAIL ${guest?.msg}`)
if (guest?.success) {
  console.log('[prod] guest GET /menu/list (应403):', JSON.stringify(await call('GET', '/menu/list', guest.data.token)))
}
