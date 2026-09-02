// 临时脚本：查询远程 DB 中 pan_crawl_task 失败记录 + 最近 cron 日志
import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'

const conn = await mysql.createConnection({
  host: '122.51.117.18',
  port: 23303,
  user: 'root',
  password: process.env.DATABASE_PASSWORD || '',
  database: 'admin_project',
  connectTimeout: 8000
})

// 1. 最近 10 条任务（任意状态）
const [tasks] = await conn.query(
  `SELECT id, mode, status, totalKeywords, processedKeywords, successCount, failCount,
          panLinkCount, importedCount, keywordSources, doubanTags, createdAt, updatedAt, finishedAt,
          LEFT(errorMessage, 500) AS errMsg
   FROM pan_crawl_task
   ORDER BY createdAt DESC LIMIT 10`
)
console.log('===== pan_crawl_task 最近 10 条 =====')
console.table(tasks.map(t => ({
  id: t.id.slice(0, 8),
  mode: t.mode,
  status: t.status,
  total: t.totalKeywords,
  done: t.processedKeywords,
  ok: t.successCount,
  fail: t.failCount,
  pan: t.panLinkCount,
  imp: t.importedCount,
  created: t.createdAt?.toISOString?.() ?? t.createdAt,
  errMsg: t.errMsg
})))

// 2. 失败任务完整 errorMessage
const [failed] = await conn.query(
  `SELECT id, status, errorMessage, createdAt
   FROM pan_crawl_task
   WHERE status = 'failed'
   ORDER BY createdAt DESC LIMIT 5`
)
console.log('\n===== failed 任务完整 errorMessage =====')
for (const f of failed) {
  console.log(`--- ${f.id} @ ${f.createdAt?.toISOString?.() ?? f.createdAt} ---`)
  console.log(f.errorMessage)
}

// 3. cron_log 中 panCrawl 相关最近 20 条
try {
  const [logs] = await conn.query(
    `SELECT level, message, createdAt
     FROM cron_log
     WHERE jobType = 'panCrawl'
     ORDER BY createdAt DESC LIMIT 20`
  )
  console.log('\n===== cron_log panCrawl 最近 20 条 =====')
  for (const l of logs) {
    console.log(`[${l.level}] ${l.createdAt?.toISOString?.() ?? l.createdAt} :: ${l.message}`)
  }
} catch (e) {
  console.log('cron_log 查询失败:', e.message)
}

await conn.end()
