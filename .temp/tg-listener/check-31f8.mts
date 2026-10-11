import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [rows]: any[] = await conn.query(
  "SELECT id, status, LEFT(COALESCE(errorMessage,''),250) AS err, LEFT(COALESCE(result,''),350) AS result, startedAt, finishedAt FROM cron_log WHERE id IN ('31f8e58f6a314c5d9a0d7b293c209576','400a56806995429ab8a771fd89ea9d09') ORDER BY startedAt",
)
for (const r of (rows as any[])) {
  console.log(`[${r.id.slice(0,8)}] [${r.status}] ${new Date(r.startedAt).toISOString()} ~ ${r.finishedAt ? new Date(r.finishedAt).toISOString() : 'RUNNING'}`)
  console.log('  err:', r.err)
  console.log('  result:', r.result?.slice(0, 320))
}
await conn.end()
