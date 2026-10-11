import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [rows]: any[] = await conn.query(
  "SELECT triggerType, status, LEFT(COALESCE(message,''),130) AS msg, createdAt FROM cron_log WHERE jobId='a0b998687dc14f9aa9e374b4860035ac' ORDER BY createdAt DESC LIMIT 3",
)
for (const r of (rows as any[])) console.log(`${new Date(r.createdAt).toISOString()} [${r.triggerType ?? '-'}] [${r.status}] ${r.msg}`)
await conn.end()
