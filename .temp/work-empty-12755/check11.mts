/** 查 externalId=1209359 的条目(任意键形态) */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const items: any[] = await seq.query(
  "SELECT id, groupKey, title, originalTitle, kind, seasonNumber, status, matchStatus, externalSource, externalId, createdAt FROM share_item WHERE externalId = '1209359' OR groupKey LIKE '%1209359%'",
  { type: 'SELECT' },
)
console.log(JSON.stringify(items, null, 1))
await seq.close()
