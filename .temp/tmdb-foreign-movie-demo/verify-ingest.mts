/**
 * 入库数据字段完整性核验：直查最近 N 分钟入库的 share 行，
 * 验证 linkStatus / tmdbMeta / fileTree / extractCode 是否按管线设计写齐。
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-foreign-movie-demo/verify-ingest.mts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
require('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })

const { Sequelize, Op } = require('sequelize')
const seq = (await import(
  new URL('../../backend/apps/crossPlatformBackend/src/config/db.ts', import.meta.url)
)).default

const Share = seq.models.Share
const since = new Date(Date.now() - 60 * 60_000)

const rows = await Share.findAll({
  where: { createdAt: { [Op.gte]: since } },
  order: [['createdAt', 'DESC']],
  limit: 50,
  raw: true
})
console.log(`最近 60 分钟入库 ${rows.length} 条\n`)

const byPlatform: Record<string, { total: number; hasMeta: number; hasTree: number; hasCode: number; valid: number }> = {}
let noMeta = 0, noTreeOnValid = 0
for (const r of rows) {
  const p = r.platform || 'OTHER'
  byPlatform[p] ??= { total: 0, hasMeta: 0, hasTree: 0, hasCode: 0, valid: 0 }
  byPlatform[p].total++
  if (r.tmdbMeta) byPlatform[p].hasMeta++
  else noMeta++
  if (r.fileTree) byPlatform[p].hasTree++
  if (r.extractCode) byPlatform[p].hasCode++
  if (Number(r.linkStatus) === 1) {
    byPlatform[p].valid++
    if (!r.fileTree) noTreeOnValid++
  }
}
console.table(byPlatform)
console.log(`tmdbMeta 缺失: ${noMeta}/${rows.length}`)
console.log(`活链无树（待后续链检/文件树任务补齐）: ${noTreeOnValid}`)

console.log('\n样例（前 10 条）:')
for (const r of rows.slice(0, 10)) {
  const meta = r.tmdbMeta ? (typeof r.tmdbMeta === 'string' ? JSON.parse(r.tmdbMeta) : r.tmdbMeta) : null
  console.log(`  [${r.platform}] ${r.title} | 链接${r.linkStatus === 1 ? '有效' : r.linkStatus === 2 ? '失效' : r.linkStatus === 3 ? '异常' : '未检'} | TMDB: ${meta ? `${meta.title}(${meta.year})` : '—'} | 树: ${r.fileTree ? '✓' : '✗'} | 码: ${r.extractCode || '—'}`)
}

await seq.close()
process.exit(0)
