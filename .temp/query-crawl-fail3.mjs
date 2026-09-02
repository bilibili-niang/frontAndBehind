import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: process.env.DATABASE_PASSWORD || '', database: 'admin_project', connectTimeout: 8000
})
const [logs] = await conn.query(
  `SELECT status, message, errorMessage, duration, createdAt FROM cron_log WHERE jobType='panCrawl' ORDER BY createdAt DESC LIMIT 15`
)
console.log('===== cron_log panCrawl 最近 15 条 =====')
for (const l of logs) console.log(`[${l.status}] ${new Date(l.createdAt).toISOString()} :: ${String(l.message).slice(0,200)} ${l.errorMessage ? 'ERR: '+String(l.errorMessage).slice(0,300) : ''}`)
const [provs] = await conn.query(`SELECT * FROM pan_crawl_search_provider`)
console.log('\n===== providers =====')
for (const p of provs) console.log(JSON.stringify({ ...p, apiKey: p.apiKey ? String(p.apiKey).slice(0,8)+'...' : null }))
const [jobs] = await conn.query(`SELECT * FROM cron_job WHERE type='panCrawl'`)
console.log('\n===== cron_job =====')
console.log(JSON.stringify(jobs, null, 2))
await conn.end()
