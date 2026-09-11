/**
 * 「网盘资源」默认类型标签回填脚本（幂等，支持 --dry-run）
 *
 * 背景：2026-09-11 曾决策退役该标签（见 .temp/cleanup-pan-resource-tag/），
 * 同日推翻——爬取资源需要有一个默认且不可修改的「网盘资源」类型：
 *   - 爬虫入库默认打标已恢复（PanCrawlService.persistResource，commit 53a2ce6b）
 *   - setShareTags 对 crawl 来源强制保留该标签（服务层守卫）
 *   - 本脚本补齐存量：sourceType='crawl' 且未挂该标签的资源全部补挂
 *
 * 动作：
 *   1. 确保 sharetag 中存在「网盘资源」（资源分类 类型下，缺失则重建）
 *   2. 为 sourceType='crawl' 且未挂载该标签的资源插入 sharetagmap
 *
 * 用法（在仓库根执行，.env 指向目标库）：
 *   node --env-file=backend/apps/crossPlatformBackend/.env .temp/backfill-pan-tag/run.ts          # 实跑
 *   DRY_RUN=1 node --env-file=backend/apps/crossPlatformBackend/.env .temp/backfill-pan-tag/run.ts # 只看不写
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
// app 的 node_modules 里解析 mysql2（.temp 目录在 workspace 外）
const require = createRequire(join(repoRoot, 'backend/apps/crossPlatformBackend/package.json'))
const mysql = require('mysql2/promise')

const DRY_RUN = process.env.DRY_RUN === '1'
const TAG_NAME = '网盘资源'
const TYPE_NAME = '资源分类'

const required = ['DATABASE_HOST', 'DATABASE_PORT', 'USER_NAME', 'DATABASE_PASSWORD', 'DATABASE_NAME']
const missing = required.filter((k) => !process.env[k])
if (missing.length) {
  console.error(`缺少环境变量: ${missing.join(', ')}（用 --env-file 指向 backend/apps/crossPlatformBackend/.env）`)
  process.exit(1)
}

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})

// 1. 确保标签行存在（可能在退役清理中被删）
const [typeRows] = await conn.execute(
  'SELECT id FROM sharetagtype WHERE name = ? AND deletedAt IS NULL LIMIT 1',
  [TYPE_NAME],
) as any
let typeId = typeRows[0]?.id
if (!typeId) {
  console.error(`标签类型「${TYPE_NAME}」不存在，请先跑 seed-share-tags`)
  process.exit(1)
}
let [tagRows] = await conn.execute(
  'SELECT id, deletedAt FROM sharetag WHERE name = ? LIMIT 1',
  [TAG_NAME],
) as any
let tagId = tagRows[0]?.id
if (!tagId) {
  if (DRY_RUN) {
    console.log(`[dry-run] 标签「${TAG_NAME}」缺失，实跑时将重建`)
    tagId = 'dry-run'
  } else {
    const [ins] = await conn.execute(
      "INSERT INTO sharetag (id, typeId, name, sort, isBuiltin, createdAt, updatedAt) VALUES (REPLACE(UUID(), '-', ''), ?, ?, 0, 1, NOW(), NOW())",
      [typeId, TAG_NAME],
    ) as any
    const [created] = await conn.execute('SELECT id FROM sharetag WHERE name = ? LIMIT 1', [TAG_NAME]) as any
    tagId = created[0].id
    console.log(`已重建标签「${TAG_NAME}」: ${tagId}`)
  }
} else if (tagRows[0].deletedAt) {
  await conn.execute('UPDATE sharetag SET deletedAt = NULL WHERE id = ?', [tagId])
  console.log(`标签「${TAG_NAME}」曾被软删，已恢复`)
}

// 2. 找出未挂载的爬取资源
const [pending] = await conn.execute(
  `SELECT s.id, s.title FROM share s
   WHERE s.sourceType = 'crawl' AND s.deletedAt IS NULL
     AND NOT EXISTS (SELECT 1 FROM sharetagmap m WHERE m.shareId = s.id AND m.tagId = ?)`,
  [tagId],
) as any
console.log(`待回填: ${pending.length} 条`)

if (DRY_RUN) {
  for (const r of pending.slice(0, 5)) console.log('  例:', r.id.slice(0, 8), r.title)
  console.log('[dry-run] 未写入任何数据')
} else if (pending.length) {
  const [result] = await conn.execute(
    `INSERT INTO sharetagmap (id, tagId, shareId, createdAt)
     SELECT REPLACE(UUID(), '-', ''), ?, s.id, NOW() FROM share s
     WHERE s.sourceType = 'crawl' AND s.deletedAt IS NULL
       AND NOT EXISTS (SELECT 1 FROM sharetagmap m WHERE m.shareId = s.id AND m.tagId = ?)`,
    [tagId, tagId],
  ) as any
  console.log(`已插入映射: ${result.affectedRows} 条`)
} else {
  console.log('无待回填数据')
}

const [total] = await conn.execute(
  `SELECT COUNT(*) AS n FROM share s WHERE s.sourceType='crawl' AND s.deletedAt IS NULL
     AND EXISTS (SELECT 1 FROM sharetagmap m WHERE m.shareId = s.id AND m.tagId = ?)`,
  [tagId],
) as any
console.log(`回填后挂载覆盖: ${total[0].n} 条`)
await conn.end()
