/** 验证 key 更新后爬取任务复活：panCrawl 任务状态 + cron_log 最新记录 + 新入库资源 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [tasks]: any = await conn.query(`SELECT status, processedKeywords, totalKeywords, importedCount, errorMessage FROM pan_crawl_task ORDER BY createdAt DESC LIMIT 1`)
console.log('最新爬取任务:', JSON.stringify(tasks[0]))
const [logs]: any = await conn.query(`SELECT status, message, startedAt FROM cron_log ORDER BY startedAt DESC LIMIT 3`)
for (const l of logs) console.log(`cron_log: [${l.status}] ${String(l.message || '').slice(0, 70)} @${String(l.startedAt).slice(0, 19)}`)
const [shares]: any = await conn.query(`SELECT title, platform, linkStatus FROM share WHERE taskId IS NOT NULL AND deletedAt IS NULL ORDER BY createdAt DESC LIMIT 3`)
for (const s of shares) console.log(`最新资源: ${s.platform} ${String(s.title).slice(0, 30)} linkStatus=${s.linkStatus}`)
await conn.end()
process.exit(0)
