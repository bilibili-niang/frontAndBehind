/** 验证 e:tmdb:1209359(Border)数据链:条目(含软删/隐藏)→ 边(含 status!=0)→ 资源(含已删) */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const items: any[] = await seq.query(
  "SELECT id, groupKey, title, status, matchStatus, createdAt, updatedAt FROM share_item WHERE groupKey LIKE 'e:tmdb:1209359%'",
  { type: 'SELECT' },
)
console.log('=== 条目(含隐藏) ===', JSON.stringify(items, null, 1))

if (items.length) {
  const edges: any[] = await seq.query(
    'SELECT id, shareId, status, createdAt FROM share_item_map WHERE itemId IN (:ids)',
    { replacements: { ids: items.map((i) => i.id) }, type: 'SELECT' },
  )
  console.log('=== 边(含 status!=0) ===', JSON.stringify(edges, null, 1))
  const shareIds = [...new Set(edges.map((e) => e.shareId))]
  if (shareIds.length) {
    const shares: any[] = await seq.query(
      'SELECT id, title, platform, status, linkStatus, hasTree, deletedAt FROM share WHERE id IN (:ids)',
      { replacements: { ids: shareIds }, type: 'SELECT' },
    )
    console.log('=== 资源(含已删) ===', JSON.stringify(shares, null, 1))
  }
}

// 顺带统计:条目总数 / 有正常边且资源公开口径的条目组数(对照列表 total=23283)
const [cnt]: any = await seq.query(
  `SELECT
    (SELECT COUNT(*) FROM share_item WHERE status = 0) AS itemCount,
    (SELECT COUNT(DISTINCT SUBSTRING_INDEX(groupKey, ':', 3)) FROM share_item WHERE status = 0) AS workCount`,
  { type: 'SELECT' },
)
console.log('=== 条目/影片键总数 ===', JSON.stringify(cnt))
await seq.close()
