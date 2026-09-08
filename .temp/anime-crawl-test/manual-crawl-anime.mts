/**
 * 手动爬取测试：动漫关键词、不传 searchSuffix（不设 site 过滤）、不传 token（本地环境免鉴权验证）
 */
const BASE = 'http://localhost:30033/api'

async function main() {
  // 1. 创建 manual 任务
  const createRes = await fetch(`${BASE}/pan-crawl/task`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'manual',
      keywords: ['千与千寻', '鬼灭之刃', '咒术回战', '间谍过家家'],
      pageLimit: 1,
      remark: '动漫关键词手动爬取测试'
    })
  })
  const createJson = await createRes.json()
  console.log('=== 创建任务 ===')
  console.log('HTTP', createRes.status)
  console.log(JSON.stringify(createJson, null, 2))

  if (!createJson?.success) {
    console.log('创建失败，结束')
    return
  }
  const taskId = createJson.data?.taskId || createJson.data?.id
  console.log('taskId =', taskId)

  // 2. 轮询进度（最长 8 分钟）
  for (let i = 0; i < 48; i++) {
    await new Promise(r => setTimeout(r, 10000))
    const progRes = await fetch(`${BASE}/pan-crawl/task/${taskId}/progress`)
    const progJson = await progRes.json()
    const p = progJson?.data || {}
    console.log(`[${new Date().toLocaleTimeString()}] status=${p.status} progress=${p.progress ?? '?'}% keywords=${p.completedKeywords ?? '?'}/${p.totalKeywords ?? '?'} extracted=${p.extractedCount ?? '?'} imported=${p.importedCount ?? '?'}`)
    if (['success', 'failed', 'canceled'].includes(p.status)) {
      console.log('=== 最终进度 ===')
      console.log(JSON.stringify(progJson, null, 2))
      break
    }
  }

  // 3. 查爬取结果
  const listRes = await fetch(`${BASE}/pan-crawl/resource?taskId=${taskId}&current=1&size=50`)
  const listJson = await listRes.json()
  console.log('=== 爬取结果（前 50 条） ===')
  const records = listJson?.data?.records || []
  for (const r of records) {
    console.log(`- [${r.platform}] ${r.title || r.keyword} | link=${(r.link || r.panLink || '')?.slice(0, 60)}...`)
  }
  console.log(`共 ${listJson?.data?.total ?? 0} 条`)
}

main().catch(e => { console.error('脚本异常:', e); process.exit(1) })
