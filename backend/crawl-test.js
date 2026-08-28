// 测试爬取任务：创建任务 → 等待完成 → 查数据库变化
const BASE = 'http://localhost:3279/api/pan-crawl'

async function main() {
  // 1. 记录爬取前 share 数量
  const mysql = require('mysql2/promise')
  const conn = await mysql.createConnection({host:'122.51.117.18',port:23303,user:'root',password:'mysql_azHdJz',database:'admin_project'})
  const [before] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl'")
  console.log(`[BEFORE] Share crawl count: ${before[0].cnt}`)

  // 2. 创建 manual 爬取任务
  const res = await fetch(`${BASE}/task`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      mode: 'manual',
      keywords: ['流浪地球3 4K 网盘资源', '三体电视剧 百度网盘'],
      pageLimit: 1,
      searchSuffix: '夸克网盘 百度网盘 阿里云盘'
    })
  })
  const task = await res.json()
  console.log(`[TASK] Created: ${task.data.id}, status: ${task.data.status}`)

  // 3. 轮询任务进度
  const taskId = task.data.id
  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 3000))
    const pRes = await fetch(`${BASE}/task/${taskId}/progress`)
    const p = await pRes.json()
    const d = p.data
    console.log(`[PROGRESS] ${d.status} | keywords: ${d.processedKeywords}/${d.totalKeywords} | success: ${d.successCount} fail: ${d.failCount} | links: ${d.panLinkCount} imported: ${d.importedCount} dup: ${d.duplicateCount}`)
    if (['success', 'failed', 'canceled'].includes(d.status)) break
  }

  // 4. 查数据库变化
  const [after] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl'")
  console.log(`[AFTER] Share crawl count: ${after[0].cnt}`)
  console.log(`[DIFF] New records: ${after[0].cnt - before[0].cnt}`)

  // 5. 查最新记录
  const [latest] = await conn.execute("SELECT id,title,platform,url,createdAt FROM share WHERE sourceType='crawl' ORDER BY createdAt DESC LIMIT 3")
  console.log('[LATEST]', JSON.stringify(latest, null, 2))

  await conn.end()
}

main().catch(e => console.error('ERROR:', e.message))
