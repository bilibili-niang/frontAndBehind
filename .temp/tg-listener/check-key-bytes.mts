import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [rows]: any[] = await conn.query(
  "SELECT configKey, LENGTH(configKey) AS keyLen, HEX(LEFT(configKey, 10)) AS keyHex, LEFT(configValue, 50) AS val, LENGTH(configValue) AS valLen FROM cron_config WHERE configKey LIKE '%elegram%' OR configKey LIKE '%irror%'",
)
console.log(JSON.stringify(rows, null, 1))
// 用后端同款查询语义直接试
const [hit]: any[] = await conn.query(
  "SELECT configValue FROM cron_config WHERE configKey = 'telegramChannelMirror'",
)
console.log('精确匹配命中:', (hit as any[]).length)
await conn.end()
