/** cron_config 写反代基址 */
import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const id = 'tgchannelmirror00000000000000000'
await conn.query(
  `INSERT INTO cron_config (id, configKey, configValue, description, createdAt, updatedAt) VALUES (?, ?, ?, ?, NOW(), NOW())
   ON DUPLICATE KEY UPDATE configValue = VALUES(configValue), updatedAt = NOW()`,
  [id, 'telegramChannelMirror', 'https://tg.fight4beauty.com', 'TG 网盘频道抓取反代基址(转 t.me/s/)'],
)
console.log('telegramChannelMirror 写入完成')
await conn.end()
