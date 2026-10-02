/**
 * 盘点远程生产库「未经 AI 识别」资源规模（只读）
 * 用法：cd backend/apps/crossPlatformBackend && node -e "..." 不方便，直接：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/inventory.mts
 * 连接：复用 .env.development 的远程库配置（122.51.117.18:23303，生产数据全集）
 */
import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')

const conn = await mysql.createConnection({
  host: '122.51.117.18',
  port: 23303,
  user: 'root',
  password: 'mysql_azHdJz',
  database: 'admin_project',
  connectTimeout: 15000
})

const q = async (sql: string) => {
  const [rows] = await conn.query(sql)
  return rows as any[]
}

const total = await q("SELECT COUNT(*) n FROM share WHERE deletedAt IS NULL")
const byStatus = await q("SELECT status, COUNT(*) n FROM share WHERE deletedAt IS NULL GROUP BY status ORDER BY n DESC")
const unreviewed = await q("SELECT COUNT(*) n FROM share WHERE deletedAt IS NULL AND aiReviewStatus IS NULL")
const unreviewedOnline = await q("SELECT COUNT(*) n FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL")
const unreviewedTree = await q("SELECT COUNT(*) n FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL AND fileTree IS NOT NULL")
const unreviewedNoTree = await q("SELECT COUNT(*) n FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL AND fileTree IS NULL")
const reviewedStats = await q("SELECT aiReviewStatus, COUNT(*) n FROM share WHERE deletedAt IS NULL AND aiReviewStatus IS NOT NULL GROUP BY aiReviewStatus ORDER BY n DESC")
const unreviewedByPlatform = await q("SELECT platform, COUNT(*) n FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL GROUP BY platform ORDER BY n DESC")
const unreviewedBySource = await q("SELECT sourceType, COUNT(*) n FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL GROUP BY sourceType ORDER BY n DESC")
const treeFileCountStats = await q(`SELECT
  SUM(CASE WHEN JSON_LENGTH(fileTree, '$.fileCount') IS NOT NULL THEN 1 ELSE 0 END) hasFileCount,
  COUNT(*) total FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL AND fileTree IS NOT NULL`)
const itemStats = await q("SELECT (SELECT COUNT(*) FROM share_item) items, (SELECT COUNT(*) FROM share_item_map) maps")
const itemsCoveredShares = await q("SELECT COUNT(DISTINCT shareId) n FROM share_item_map")

console.log('== share 总量（未软删）==', total[0].n)
console.log('== status 分布 ==', JSON.stringify(byStatus))
console.log('== aiReviewStatus 已审分布 ==', JSON.stringify(reviewedStats))
console.log('== 未审（aiReviewStatus IS NULL）==', unreviewed[0].n, '；其中上架中(status=0)：', unreviewedOnline[0].n)
console.log('   上架中未审且有树：', unreviewedTree[0].n, '；无树：', unreviewedNoTree[0].n)
console.log('== 上架中未审 平台分布 ==', JSON.stringify(unreviewedByPlatform))
console.log('== 上架中未审 sourceType 分布 ==', JSON.stringify(unreviewedBySource))
console.log('== 未审有树 fileCount 字段存在性 ==', JSON.stringify(treeFileCountStats[0]))
console.log('== share_item / share_item_map ==', JSON.stringify(itemStats[0]), '；有 item 的资源数：', itemsCoveredShares[0].n)

// 抽样看未审资源长什么样
const sample = await q(`SELECT id, title, platform, sourceType, createdAt, 
  JSON_LENGTH(fileTree, '$.fileCount') fc
  FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL AND fileTree IS NOT NULL
  ORDER BY createdAt DESC LIMIT 12`)
console.log('== 样本（最新 12 条有树未审）==')
for (const s of sample) console.log(' ', s.id.slice(0, 8), s.platform, s.sourceType, 'fc=' + s.fc, String(s.title).slice(0, 44))

// 未审中有树资源的 createdAt 日期分布（判断是哪批导入进来的）
const byDate = await q(`SELECT DATE(createdAt) d, COUNT(*) n FROM share 
  WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus IS NULL GROUP BY DATE(createdAt) ORDER BY d DESC LIMIT 15`)
console.log('== 未审 createdAt 日期分布（近 15 天）==')
for (const r of byDate) console.log(' ', r.d, r.n)

await conn.end()
