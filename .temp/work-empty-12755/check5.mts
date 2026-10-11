/** 查 Border 卡:条目 → 边 → 资源状态链,对照列表 versionCount 与作品页公开口径 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

// 1. 找 Border 条目(2023 年那部)
const items: any[] = await seq.query(
  "SELECT id, groupKey, title, kind, seasonNumber, status, matchStatus, externalSource, externalId, year, voteAverage, posterPath FROM share_item WHERE title = 'Border'",
  { type: 'SELECT' },
)
console.log('=== Border 条目 ===', JSON.stringify(items, null, 1))

for (const it of items) {
  const edges: any[] = await seq.query(
    'SELECT id, shareId, status, evidence IS NOT NULL AS hasEvidence FROM share_item_map WHERE itemId = :id',
    { replacements: { id: it.id }, type: 'SELECT' },
  )
  console.log(`--- ${it.groupKey} 边:`, JSON.stringify(edges))
  if (edges.length) {
    const shares: any[] = await seq.query(
      `SELECT id, title, platform, status, linkStatus, hasTree, fileTreePath IS NOT NULL AS hasFileTreePath,
              JSON_EXTRACT(tmdbMeta, '$.tmdbId') AS metaTmdbId, deletedAt
       FROM share WHERE id IN (:ids)`,
      { replacements: { ids: edges.map((e) => e.shareId) }, type: 'SELECT' },
    )
    console.log(`--- ${it.groupKey} 资源:`, JSON.stringify(shares, null, 1))
  }
}
await seq.close()
