/**
 * 排查首页作品 e:tmdb:12755 点进无网盘资源问题：
 * 查 share_item 条目 / share_item_map 边 / 对面 share 资源的状态链
 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')

// 解析 .env.development
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/)
  if (m) env[m[1]] = m[2].trim()
}

const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, {
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  dialect: 'mysql',
  logging: false,
})

const workKey = 'e:tmdb:12755'

// 1. 该影片键下的全部条目（含隐藏）
const items: any[] = await seq.query(
  `SELECT id, groupKey, title, kind, seasonNumber, status, matchStatus, externalSource, externalId
   FROM share_item WHERE groupKey LIKE :pat`,
  { replacements: { pat: `${workKey}%` }, type: 'SELECT' },
)
console.log('=== share_item 条目 ===', JSON.stringify(items, null, 2))

if (items.length) {
  const itemIds = items.map((i) => i.id)
  // 2. 边
  const edges: any[] = await seq.query(
    `SELECT id, itemId, shareId, status, evidence FROM share_item_map WHERE itemId IN (:ids)`,
    { replacements: { ids: itemIds }, type: 'SELECT' },
  )
  console.log('=== share_item_map 边 ===', JSON.stringify(edges.map((e) => ({ ...e, evidence: e.evidence ? 'has' : null })), null, 2))

  const shareIds = [...new Set(edges.map((e: any) => e.shareId))]
  if (shareIds.length) {
    // 3. 对面资源
    const shares: any[] = await seq.query(
      `SELECT id, title, platform, status, linkStatus, hasTree, url IS NOT NULL AND url != '' AS hasUrl, deletedAt
       FROM share WHERE id IN (:ids)`,
      { replacements: { ids: shareIds }, type: 'SELECT' },
    )
    console.log('=== share 资源 ===', JSON.stringify(shares, null, 2))
  } else {
    console.log('=== 无任何边 ===')
  }
}

// 4. 旧 film 边（works 旧接口数据源）在不在
const films: any[] = await seq.query(
  `SELECT COUNT(*) AS cnt FROM share_film WHERE tmdbId = :tid`,
  { replacements: { tid: 12755 }, type: 'SELECT' },
).catch(() => [{ cnt: '表不存在' }])
console.log('=== share_film 旧边数 ===', films)

await seq.close()
