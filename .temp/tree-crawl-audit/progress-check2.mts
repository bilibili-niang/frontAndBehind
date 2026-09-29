/** 附属查询：修复部署后进度核查 v2（只读） */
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
const now = await q(`SELECT NOW() AS n, @@session.time_zone AS tz`)
console.log(`生产库 NOW(): ${String(now[0].n).slice(0, 19)} tz=${now[0].tz} | 本地时间: ${new Date().toLocaleString()}`)

console.log('\n=== cron_log 全任务最近 6 条 ===')
const logs = await q(`SELECT jobName, triggerType, status, message, createdAt FROM cron_log ORDER BY createdAt DESC LIMIT 6`)
for (const l of logs) console.log(`- [${String(l.createdAt).slice(5, 19)}] ${String(l.jobName).slice(0, 20)} ${l.status} ${String(l.message).slice(0, 60)}`)

console.log('\n=== treeRefresh 任务行状态 ===')
const tr = await q(`SELECT enabled, status, lastRunAt, lastRunStatus, runCount, nextRunAt FROM cron_job WHERE id='aa3a82c307b04c56bb71d6ec2d4612e5'`)
console.log(JSON.stringify(tr[0]))

console.log('\n=== 无树存量（分项 COUNT） ===')
const a = await q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL`)
const b = await q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND JSON_EXTRACT(fileTree, '$.noTreeProbedAt') IS NOT NULL`)
const c = await q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') = CAST('null' AS JSON)`)
console.log(`- 纯 NULL（未探，基线 17697）: ${a[0].n}`)
console.log(`- 已带哨兵（本轮出队）: ${b[0].n}`)
console.log(`- tree=JSON null（历史）: ${c[0].n}`)
await conn.end()
