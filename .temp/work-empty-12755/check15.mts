/** 查被摘旧组现状 + 当前列表孔子卡 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const items: any[] = await seq.query(
  "SELECT id, groupKey, title, status FROM share_item WHERE id IN ('5b040620d13d41008dfe1156a383e377','0c3d5e9297054e9c8ef7158eb4ba4b71')",
  { type: 'SELECT' },
)
console.log('被摘旧条目:', JSON.stringify(items))
const shares: any[] = await seq.query(
  "SELECT id, title, totalSizePath, status, linkStatus, hasTree FROM share WHERE id IN ('6f2c6c5a00d44af7bf4d643f68d121e9','dbfccea4f09b4e2c93e29c647633581b')",
  { type: 'SELECT' },
)
console.log('两个孔子资源:', JSON.stringify(shares, null, 1))
await seq.close()
