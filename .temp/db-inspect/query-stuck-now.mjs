import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: process.env.DATABASE_PASSWORD || '', database: 'admin_project', connectTimeout: 8000
})
const [rows] = await conn.query(
  `SELECT id, status, totalKeywords, processedKeywords, successCount, failCount, createdAt, updatedAt
   FROM pan_crawl_task WHERE status IN ('running','pending')`
)
console.log(JSON.stringify(rows, null, 2))
await conn.end()
