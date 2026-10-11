import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [rows]: any[] = await conn.query(
  "SELECT status, LEFT(COALESCE(errorMessage,''),200) AS err, LEFT(COALESCE(result,''),400) AS result, createdAt FROM cron_log WHERE jobId='a0b998687dc14f9aa9e374b4860035ac' ORDER BY createdAt DESC LIMIT 3",
)
for (const r of (rows as any[]).reverse()) {
  console.log(`[${r.status}] ${new Date(r.createdAt).toISOString()}`)
  if (r.err) console.log('  err:', r.err)
  if (r.result) console.log('  result:', r.result.slice(0, 300))
}
await conn.end()
