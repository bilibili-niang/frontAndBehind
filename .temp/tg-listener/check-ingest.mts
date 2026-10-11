/** 查 telegram 来源入库实况 */
import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const req = appRequire
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [rows]: any[] = await conn.query(
  "SELECT platform, COUNT(*) AS n, SUM(linkStatus=1) AS valid FROM share WHERE source='telegram' GROUP BY platform",
)
console.log('telegram 来源按平台:', JSON.stringify(rows))
const [recent]: any[] = await conn.query(
  "SELECT title, platform, linkStatus, extractCode, createdAt FROM share WHERE source='telegram' ORDER BY createdAt DESC LIMIT 5",
)
for (const r of recent as any[]) console.log(`  ${r.platform} [${r.linkStatus}] code=${r.extractCode ?? '-'} ${String(r.title).slice(0, 36)} @ ${new Date(r.createdAt).toISOString()}`)
await conn.end()
