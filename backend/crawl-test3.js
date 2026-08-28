// 最终测试：创建任务 → 等待 → 验证远程数据库变化
const BASE = 'http://localhost:3279/api/pan-crawl'
const mysql = require('mysql2/promise')

async function main() {
  const conn = await mysql.createConnection({host:'122.51.117.18',port:23303,user:'root',password:'mysql_azHdJz',database:'admin_project'})
  const [before] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl' AND deletedAt IS NULL")
  console.log(`[BEFORE] Share crawl count: ${before[0].cnt}`)

  // 创建 manual 任务（用已知能返回好结果的查询词）
  const res = await fetch(`${BASE}/task`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      mode: 'manual',
      keywords: ['疯狂动物城 百度网盘资源', '阿凡达2 百度网盘下载'],
      pageLimit: 1
    })
  })
  const task = await res.json()
  const taskId = task.data.id
  console.log(`[TASK] Created: ${taskId}, status: ${task.data.status}`)

  // 轮询进度
  for (let i = 0; i < 15; i++) {
    await new Promise(r => setTimeout(r, 3000))
    const pRes = await fetch(`${BASE}/task/${taskId}/progress`)
    const p = await pRes.json()
    const d = p.data
    console.log(`[PROGRESS] ${d.status} | kw: ${d.processedKeywords}/${d.totalKeywords} | ok: ${d.successCount} fail: ${d.failCount} | links: ${d.panLinkCount} imported: ${d.importedCount} dup: ${d.duplicateCount}`)
    if (['success', 'failed', 'canceled'].includes(d.status)) break
  }

  // 验证远程数据库
  const [after] = await conn.execute("SELECT COUNT(*) as cnt FROM share WHERE sourceType='crawl' AND deletedAt IS NULL")
  console.log(`[AFTER] Share crawl count: ${after[0].cnt}`)
  console.log(`[DIFF] New records: ${after[0].cnt - before[0].cnt}`)

  if (after[0].cnt > before[0].cnt) {
    const [newRecords] = await conn.execute("SELECT id,title,platform,url,source,searchQuery,taskId FROM share WHERE sourceType='crawl' AND deletedAt IS NULL ORDER BY createdAt DESC LIMIT 5")
    console.log('[NEW RECORDS]', JSON.stringify(newRecords, null, 2))
  }

  // 检查 task 表
  const [taskRow] = await conn.execute(`SELECT id,status,mode,importedCount,panLinkCount FROM pan_crawl_task WHERE id='${taskId}'`)
  console.log('[TASK IN DB]', JSON.stringify(taskRow, null, 2))

  await conn.end()
}

main().catch(e => console.error('ERROR:', e.message))
