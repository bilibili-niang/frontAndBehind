/** 附属查询：修复部署后 treeRefresh 实跑进度核查（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME, connectTimeout: 10_000,
})
const q = async (sql: string) => (await conn.query(sql))[0] as any[]
const now = await q(`SELECT NOW() AS n`)
console.log(`生产库当前时间: ${String(now[0].n).slice(0, 19)}（UTC）\n`)

console.log('=== 1. treeRefresh 最近触发记录（cron_log） ===')
const triggers = await q(
  `SELECT status, message, createdAt FROM cron_log
   WHERE jobId = 'aa3a82c307b04c56bb71d6ec2d4612e5' ORDER BY createdAt DESC LIMIT 4`
)
for (const t of triggers) console.log(`- [${String(t.createdAt).slice(5, 19)}] ${t.status} ${String(t.message).slice(0, 80)}`)

console.log('\n=== 2. 每批实际消化量（app_log 最新完成日志） ===')
const done = await q(
  `SELECT message, createdAt FROM app_log
   WHERE message LIKE '%ShareFileTree] 任务完成%' ORDER BY id DESC LIMIT 5`
)
for (const d of done) console.log(`- [${String(d.createdAt).slice(5, 19)}] ${String(d.message).slice(0, 120)}`)

console.log('\n=== 3. 无树存量趋势（修复前基线 17697） ===')
const [cnt] = await q(
  `SELECT
     SUM(fileTree IS NULL) AS pureNull,
     SUM(JSON_EXTRACT(fileTree, '$.noTreeProbedAt') IS NOT NULL) AS sentinel,
     COUNT(*) AS totalNoTree
   FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1)
     AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') = CAST('null' AS JSON))`
)
console.log(`- 纯 NULL（未探）: ${(cnt as any)[0].pureNull}`)
console.log(`- 已带哨兵（本轮出队）: ${(cnt as any)[0].sentinel}`)
console.log(`- 无树合计: ${(cnt as any)[0].totalNoTree}（基线 17697，降了多少 = 已出队量）`)
await conn.end()
