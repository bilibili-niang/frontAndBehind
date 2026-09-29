import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const now = await q(`SELECT NOW() AS n`)
console.log(`生产库当前时间: ${String(now[0].n).slice(0, 19)}`)
const tr = await q(`SELECT enabled, status, config, lastRunAt, nextRunAt, runCount FROM cron_job WHERE type='treeRefresh' AND enabled=1`)
for (const t of tr as any[]) {
  console.log(`treeRefresh 启用行: status=${t.status} runCount=${t.runCount}`)
  console.log(`  lastRunAt=${String(t.lastRunAt).slice(0, 19)}`)
  console.log(`  nextRunAt=${String(t.nextRunAt).slice(0, 19)}`)
  console.log(`  config=${t.config}`)
}
const c = await q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL AND platform IN ('ALIYUN','BAIDU','QUARK')`)
console.log(`noTree 余量（可建树平台）: ${c[0].n}`)
await conn.end()
process.exit(0)
