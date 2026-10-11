/** 查孔子组:条目(含 updatedAt)→ 边 → 资源状态,对照首页死卡 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const items: any[] = await seq.query(
  "SELECT id, groupKey, title, status, matchStatus, createdAt, updatedAt FROM share_item WHERE title = '孔子' OR title LIKE '孔子%'",
  { type: 'SELECT' },
)
console.log('=== 孔子条目 ===', JSON.stringify(items, null, 1))
for (const it of items) {
  const edges: any[] = await seq.query(
    'SELECT id, shareId, status FROM share_item_map WHERE itemId = :id',
    { replacements: { id: it.id }, type: 'SELECT' },
  )
  console.log(`--- ${it.groupKey} 边:`, JSON.stringify(edges))
  if (edges.length) {
    const shares: any[] = await seq.query(
      'SELECT id, title, platform, status, linkStatus, hasTree, deletedAt FROM share WHERE id IN (:ids)',
      { replacements: { ids: edges.map((e) => e.shareId) }, type: 'SELECT' },
    )
    console.log(`--- ${it.groupKey} 资源:`, JSON.stringify(shares, null, 1))
  }
}
await seq.close()
