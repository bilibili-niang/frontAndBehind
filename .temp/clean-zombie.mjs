// 清理僵尸爬取任务：e108e90c 卡 running 超 24h，标 failed + 同步 cron_job
import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: process.env.DATABASE_PASSWORD || '', database: 'admin_project', connectTimeout: 8000,
  dateStrings: true
})

const TASK_ID = 'e108e90cd7a347d0ba307adc98b43e30'

// 1. 清理前快照
const [before] = await conn.query(
  `SELECT id, status, processedKeywords, totalKeywords, updatedAt FROM pan_crawl_task WHERE id = ?`,
  [TASK_ID]
)
console.log('清理前:', JSON.stringify(before[0]))
if (!before[0] || before[0].status !== 'running') {
  console.log('任务不存在或已非 running，中止')
  await conn.end()
  process.exit(0)
}

// 2. 标失败（ORM 按 UTC 写 DATETIME，这里用 UTC_TIMESTAMP 保持一致）
const [res] = await conn.query(
  `UPDATE pan_crawl_task
   SET status = 'failed',
       errorMessage = '僵尸任务兜底：手动清理（任务卡 running 超 24 小时无进度，挂死于搜索请求）',
       finishedAt = UTC_TIMESTAMP(),
       updatedAt = UTC_TIMESTAMP()
   WHERE id = ? AND status = 'running'`,
  [TASK_ID]
)
console.log('pan_crawl_task affectedRows:', res.affectedRows)

// 3. 同步 cron_job：status running -> idle，记录失败信息
const [res2] = await conn.query(
  `UPDATE cron_job
   SET status = 'idle',
       lastRunStatus = 'failed',
       lastRunMessage = '上次任务为僵尸任务，已手动清理标失败'
   WHERE type = 'panCrawl' AND status = 'running'`,
)
console.log('cron_job affectedRows:', res2.affectedRows)

// 4. 回读验证
const [after] = await conn.query(
  `SELECT id, status, errorMessage, finishedAt, updatedAt FROM pan_crawl_task WHERE id = ?`,
  [TASK_ID]
)
console.log('清理后:', JSON.stringify(after[0], null, 2))
const [cj] = await conn.query(
  `SELECT name, status, lastRunStatus, lastRunMessage, nextRunAt FROM cron_job WHERE type = 'panCrawl'`
)
console.log('cron_job 现状:', JSON.stringify(cj[0]))

// 5. 确认无残留 running/pending
const [remaining] = await conn.query(
  `SELECT COUNT(*) AS n FROM pan_crawl_task WHERE status IN ('running','pending') AND deletedAt IS NULL`
)
console.log('剩余 running/pending 任务数:', remaining[0].n)

await conn.end()
