import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [cols]: any[] = await conn.query('SHOW COLUMNS FROM cron_log')
console.log('cron_log 列:', (cols as any[]).map((c) => c.Field).join(','))
const [rows]: any[] = await conn.query(
  "SELECT jobId, status, LEFT(COALESCE(message,''), 120) AS msg, createdAt FROM cron_log ORDER BY createdAt DESC LIMIT 8",
)
for (const r of (rows as any[]).reverse()) console.log(`${new Date(r.createdAt).toISOString()} [${r.status}] ${r.jobId?.slice(0,8)} | ${r.msg}`)
await conn.end()
