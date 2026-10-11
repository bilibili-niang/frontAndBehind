import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [thisRun]: any[] = await conn.query(
  "SELECT status, LEFT(COALESCE(errorMessage,''),200) AS err, LEFT(COALESCE(result,''),300) AS result, startedAt, finishedAt FROM cron_log WHERE id = '400a56806995429ab8a771fd89ea9d09'",
)
for (const r of (thisRun as any[])) console.log(`本轮 [${r.status}] ${new Date(r.startedAt).toISOString()} ~ ${r.finishedAt ? new Date(r.finishedAt).toISOString() : 'RUNNING'}\n  err: ${r.err}\n  result: ${r.result?.slice(0, 250)}`)
const [zombies]: any[] = await conn.query(
  "SELECT id, jobId, status, startedAt FROM cron_log WHERE status = 'running' AND finishedAt IS NULL ORDER BY createdAt DESC LIMIT 6",
)
console.log('僵尸 running:')
for (const z of (zombies as any[])) console.log(`  ${z.jobId?.slice(0,8)} ${new Date(z.startedAt).toISOString()}`)
await conn.end()
