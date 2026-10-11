import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [procs]: any[] = await conn.query(
  "SELECT id, time, LEFT(COALESCE(info,''), 140) AS q, state FROM information_schema.processlist WHERE command != 'Sleep' AND time > 3 ORDER BY time DESC LIMIT 8",
)
for (const p of (procs as any[])) console.log(`[${p.time}s] ${p.state} | ${p.q}`)
if (!(procs as any[]).length) console.log('(无超过 3s 的活跃查询)')
await conn.end()
