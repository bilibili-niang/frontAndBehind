// 使用已知能返回好结果的查询词测试
const BASE = 'http://localhost:3279/api/pan-crawl'
const mysql = require('mysql2/promise')

async function main() {
  const conn = await mysql.createConnection({host:'122.51.117.18',port:23303,user:'root',password:'mysql_azHdJz',database:'admin_project'})
  const [before] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl'")
  console.log(`[BEFORE] Share crawl count: ${before[0].cnt}`)

  // 使用更短、更精确的查询词（不加 searchSuffix，让关键词本身包含网盘信息）
  const res = await fetch(`${BASE}/task`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      mode: 'manual',
      keywords: ['疯狂动物城 百度网盘资源', '阿凡达2 百度网盘', '流浪地球2 网盘下载'],
      pageLimit: 1
    })
  })
  const task = await res.json()
  console.log(`[TASK] Created: ${task.data.id}, status: ${task.data.status}`)

  const taskId = task.data.id
  for (let i = 0; i < 15; i++) {
    await new Promise(r => setTimeout(r, 3000))
    const pRes = await fetch(`${BASE}/task/${taskId}/progress`)
    const p = await pRes.json()
    const d = p.data
    console.log(`[PROGRESS] ${d.status} | kw: ${d.processedKeywords}/${d.totalKeywords} | ok: ${d.successCount} fail: ${d.failCount} | links: ${d.panLinkCount} imported: ${d.importedCount} dup: ${d.duplicateCount}`)
    if (['success', 'failed', 'canceled'].includes(d.status)) break
  }

  const [after] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl'")
  console.log(`[AFTER] Share crawl count: ${after[0].cnt}`)
  console.log(`[DIFF] New records: ${after[0].cnt - before[0].cnt}`)

  if (after[0].cnt > before[0].cnt) {
    const [newRecords] = await conn.execute("SELECT id,title,platform,url,source,searchQuery FROM share WHERE sourceType='crawl' ORDER BY createdAt DESC LIMIT 5")
    console.log('[NEW RECORDS]', JSON.stringify(newRecords, null, 2))
  }

  await conn.end()
}

main().catch(e => console.error('ERROR:', e.message))
