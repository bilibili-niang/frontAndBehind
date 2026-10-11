/** 模糊查 Border 条目 + 对应资源 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const items: any[] = await seq.query(
  "SELECT id, groupKey, title, kind, seasonNumber, status, matchStatus, year FROM share_item WHERE title LIKE :pat LIMIT 20",
  { replacements: { pat: '%Border%' }, type: 'SELECT' },
)
console.log('=== LIKE %%Border%% 条目 ===', JSON.stringify(items, null, 1))

// share 资源里标题 Border 的
const shares: any[] = await seq.query(
  "SELECT id, title, platform, status, linkStatus, hasTree, viewCount, totalSizePath, createdAt FROM share WHERE title LIKE :pat AND status = 0 LIMIT 20",
  { replacements: { pat: '%Border%' }, type: 'SELECT' },
)
console.log('=== share 资源 ===', JSON.stringify(shares, null, 1))
await seq.close()
