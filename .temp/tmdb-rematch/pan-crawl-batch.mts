// @ts-nocheck
/** PanCrawl 批跑：凑 6 个片名 → 建任务 → 轮询 → 拉结果 */
const BASE = 'http://localhost:3279/api'
const ADMIN = { userName: 'admin', password: '123456' }

const TITLES = [
  { name: '进击的巨人', type: '动漫' },
  { name: 'Frieren 葬送的芙莉莲', type: '动漫' },
  { name: 'Last of Us Season 2', type: '欧美剧' },
  { name: 'Severance Season 2', type: '欧美剧' },
  { name: 'F1 电影', type: '电影' },
  { name: 'Shrinking Season 3', type: '欧美剧' }
]

async function login() {
  const r = await fetch(`${BASE}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) })
  const j = await r.json()
  if (!j?.success) throw new Error('login: ' + JSON.stringify(j))
  return j.data.token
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
  console.log('登录成功')

  console.log('\n===== 凑名单（' + TITLES.length + ' 个片名）=====')
  TITLES.forEach((t, i) => console.log(`  ${i + 1}. [${t.type}] ${t.name}`))

  // 一次性建 manual 任务，所有片名当关键词，searchSuffix 加"网盘"
  const body = {
    mode: 'manual',
    keywords: TITLES.map(t => t.name),
    pageLimit: 3,                   // 限制每个关键词最大页数，避免爆量
    searchSuffix: ' 网盘',
    remark: 'AI 凑名单跑通流程 ' + new Date().toISOString().slice(0, 10)
  }
  console.log('\n===== 创建任务 =====')
  console.log(JSON.stringify(body, null, 2))
  const create = await call(token, 'POST', '/pan-crawl/task', body)
  console.log('\n返回：', JSON.stringify(create, null, 2))
  if (!create?.success) {
    console.error('❌ 任务创建失败')
    return
  }
  const taskId = create.data?.id
  console.log(`任务 ID: ${taskId}`)

  // 轮询进度
  console.log('\n===== 轮询进度 =====')
  let lastPct = -1
  for (let i = 0; i < 120; i++) {  // 最多 10 分钟
    await new Promise(r => setTimeout(r, 5000))
    const p = await call(token, 'GET', `/pan-crawl/task/${taskId}/progress`)
    if (!p?.success) { console.log('进度查询失败', p); continue }
    const d = p.data
    const pct = d.total ? Math.floor((d.done || 0) / d.total * 100) : 0
    if (pct !== lastPct || i % 6 === 0) {
      console.log(`[${i * 5}s] status=${d.status} done=${d.done}/${d.total} ${pct}%`)
      lastPct = pct
    }
    if (['success', 'failed', 'canceled'].includes(d.status)) {
      console.log('\n===== 最终状态 =====')
      console.log(JSON.stringify(d, null, 2))
      break
    }
  }

  // 拉最终结果
  console.log('\n===== 任务详情 + 资源 =====')
  const detail = await call(token, 'GET', `/pan-crawl/task/${taskId}`)
  console.log('task:', JSON.stringify(detail, null, 2))

  const res = await call(token, 'GET', `/pan-crawl/resource?current=1&size=50&taskId=${taskId}`)
  console.log('\nresource count:', res?.data?.total || 0)
  console.log(JSON.stringify(res?.data?.records?.slice(0, 20), null, 2))
}
main().catch(e => { console.error('❌', e?.message || e); process.exit(1) })
