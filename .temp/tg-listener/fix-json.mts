import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
await conn.query(
  "UPDATE cron_config SET configValue = ? WHERE configKey = 'telegramChannelMirror'",
  ['"https://tg.fight4beauty.com"'],
)
const [check]: any[] = await conn.query("SELECT configValue, JSON_VALID(configValue) AS valid, JSON_UNQUOTE(JSON_EXTRACT(configValue,'$')) AS unquoted FROM cron_config WHERE configKey = 'telegramChannelMirror'")
console.log('修正后:', JSON.stringify((check as any[])[0]))
await conn.end()
