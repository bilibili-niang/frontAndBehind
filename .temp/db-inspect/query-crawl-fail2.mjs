// 临时脚本 2：卡住任务详情 + cron_log + provider 状态
import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'

const conn = await mysql.createConnection({
  host: '122.51.117.18',
  port: 23303,
  user: 'root',
  password: process.env.DATABASE_PASSWORD || '',
  database: 'admin_project',
  connectTimeout: 8000
})

// 1. 卡住任务详情
const [stuck] = await conn.query(
  `SELECT id, status, mode, keywordLimit, pageLimit, searchSuffix, keywords, keywordSources,
          doubanTags, cooldownDays, providerId, remark, errorMessage, createdAt, updatedAt
   FROM pan_crawl_task WHERE status = 'running' ORDER BY createdAt DESC LIMIT 3`
)
console.log('===== running 卡住任务 =====')
for (const t of stuck) {
  console.log(JSON.stringify(t, null, 2))
}

// 2. cron_log 列名探测
try {
  const [cols] = await conn.query(`SHOW COLUMNS FROM cron_log`)
  console.log('\n===== cron_log 列 =====')
  console.log(cols.map(c => c.Field).join(', '))
  const [logs] = await conn.query(
    `SELECT * FROM cron_log WHERE job_type = 'panCrawl' ORDER BY created_at DESC LIMIT 15`
  )
  console.log('===== cron_log panCrawl 最近 15 条 =====')
  for (const l of logs) {
    const time = (l.created_at || l.createdAt || '')?.toISOString?.() ?? (l.created_at || l.createdAt || '')
    console.log(`[${l.level}] ${time} :: ${String(l.message).slice(0, 200)}`)
  }
} catch (e) {
  console.log('cron_log 查询失败:', e.message)
}

// 3. 搜索 provider 配置
try {
  const [providers] = await conn.query(
    `SELECT * FROM pan_crawl_search_provider WHERE deleted_at IS NULL`
  )
  console.log('\n===== 搜索 provider =====')
  for (const p of providers) {
    console.log(JSON.stringify({ ...p, api_key: p.apiKey ? String(p.apiKey).slice(0, 6) + '...' : null }, null, 2))
  }
} catch (e) {
  console.log('provider 查询失败:', e.message)
}

// 4. cron_job 表中 panCrawl 调度配置
try {
  const [jobs] = await conn.query(
    `SELECT id, name, type, cron_expression, enabled, last_status, last_run_at, next_run_at
     FROM cron_job WHERE type = 'panCrawl'`
  )
  console.log('\n===== cron_job panCrawl =====')
  console.log(JSON.stringify(jobs, null, 2))
} catch (e) {
  console.log('cron_job 查询失败:', e.message)
}

await conn.end()
