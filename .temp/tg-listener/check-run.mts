import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [runs]: any[] = await conn.query(
  "SELECT id, status, LEFT(message, 150) AS msg, startedAt, finishedAt FROM cron_log WHERE jobId = 'a0b998687dc14f9aa9e374b4860035ac' ORDER BY createdAt DESC LIMIT 3",
)
for (const r of (runs as any[]).reverse()) console.log(`[${r.status}] ${r.startedAt ? new Date(r.startedAt).toISOString() : '-'} ~ ${r.finishedAt ? new Date(r.finishedAt).toISOString() : 'running'} | ${r.msg}`)
// telegram 入库计数
const [tg]: any[] = await conn.query("SELECT COUNT(*) AS n FROM share WHERE source='telegram'")
console.log('telegram 来源已入库:', (tg as any[])[0].n, '条')
await conn.end()
