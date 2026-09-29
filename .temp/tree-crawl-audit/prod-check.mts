/** 附属查询：直连远程生产库（.env.development 的 122.51.117.18）核查 cron 实况，只读 */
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

console.log('=== 1. 生产 cron_job 全表（seed 后实况） ===')
const jobs = await q(`SELECT id, type, name, enabled, status, lastRunAt, runCount FROM cron_job ORDER BY type`)
for (const j of jobs) {
  console.log(`- [${j.enabled ? '启用' : '停用'}] ${j.type} | ${j.name} | status=${j.status} | runCount=${j.runCount} | lastRun=${j.lastRunAt ? String(j.lastRunAt).slice(0, 19) : 'never'}`)
}

console.log('\n=== 2. 生产 cron_log 最近 10 条（调度是否活着） ===')
const logs = await q(`SELECT * FROM cron_log ORDER BY id DESC LIMIT 10`).catch(() => [])
for (const l of logs) {
  const s = JSON.stringify(l)
  console.log(`- ${s.slice(0, 200)}`)
}
if (logs.length === 0) console.log('- cron_log 无记录')

console.log('\n=== 3. 生产 share 无树存量（真实数） ===')
const [t, nt] = await Promise.all([
  q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL`),
  q(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') = CAST('null' AS JSON))`),
])
console.log(`- 资源总数: ${(t as any)[0].n}，无树: ${(nt as any)[0].n}`)
await conn.end()
