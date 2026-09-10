/**
 * 「网盘资源」标签退役清理脚本（幂等，支持 --dry-run）
 *
 * 背景：该标签是爬虫入库默认打标（来源属性），覆盖几乎全部资源，无筛选区分度。
 * 2026-09-11 起从标签体系退役：来源表达统一走 share.sourceType=crawl，
 * 标签体系只保留内容类型（影片/剧集/动漫/电子书）。
 *
 * 动作：
 *   1. 删除 shareTagMap 中「网盘资源」标签的全部映射
 *   2. 删除 shareTag 中的「网盘资源」标签行
 *
 * 用法（在仓库根执行）：
 *   node --env-file=backend/apps/crossPlatformBackend/.env .temp/cleanup-pan-resource-tag/run.ts          # 实跑
 *   DRY_RUN=1 node --env-file=backend/apps/crossPlatformBackend/.env .temp/cleanup-pan-resource-tag/run.ts # 只看不删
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

const [rows] = await conn.execute('SELECT id, name, isBuiltin FROM shareTag WHERE name = ?', [TAG_NAME])
const tag = rows[0]
if (!tag) {
  console.log(`标签「${TAG_NAME}」不存在，无需清理（已清理过）`)
  await conn.end()
  process.exit(0)
}
console.log(`找到标签: id=${tag.id} name=${tag.name} isBuiltin=${tag.isBuiltin}`)

const [mapCount] = await conn.execute('SELECT COUNT(*) AS n FROM shareTagMap WHERE tagId = ?', [tag.id])
const mappings = mapCount[0].n
console.log(`待清理映射: ${mappings} 条`)

if (DRY_RUN) {
  console.log('DRY_RUN=1，仅预览不执行。去掉 DRY_RUN 再跑一次即实删。')
  await conn.end()
  process.exit(0)
}

await conn.beginTransaction()
try {
  const [r1] = await conn.execute('DELETE FROM shareTagMap WHERE tagId = ?', [tag.id])
  const [r2] = await conn.execute('DELETE FROM shareTag WHERE id = ?', [tag.id])
  await conn.commit()
  console.log(`已删除映射 ${r1.affectedRows} 条，标签 ${r2.affectedRows} 行`)
} catch (err) {
  await conn.rollback()
  console.error('清理失败，已回滚:', err)
  await conn.end()
  process.exit(1)
}

await conn.end()
console.log('清理完成。前端标签 chips（/api/share/tag/list）与筛选将不再出现「网盘资源」。')
