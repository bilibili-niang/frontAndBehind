// 通过后端接口查任务入库 12 条（避免直连 3306）
const BASE = 'http://localhost:3279/api'
const ADMIN = { userName: 'admin', password: '123456' }

async function login() {
  const r = await fetch(`${BASE}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) })
  return (await r.json()).data.token
}
async function call(token, method, path, body?) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined
  })
  return r.json()
}

async function main() {
  const token = await login()
  const TASK = '64560bce4d5341a4aef46365a569c6a6'
  // /share/list 支持 taskId 过滤
  const res = await call(token, 'GET', `/admin/share/list?current=1&size=50&taskId=${TASK}`)
  console.log('total:', res?.data?.total)
  for (const r of (res?.data?.records || [])) {
    const tmdb = r.tmdbMeta ? `${r.tmdbMeta.title}(${r.tmdbMeta.year})` : ''
    const sq = Array.isArray(r.searchQuery) ? r.searchQuery.join(',') : (r.searchQuery || '')
    console.log(`${r.id.slice(0,8)} | ${r.title} | sq=${sq} | plat=${r.platform} | meta=${tmdb} | manualMatch=${r.manualMatch}`)
  }
}
main().catch(e => { console.error(e?.message || e); process.exit(1) })
