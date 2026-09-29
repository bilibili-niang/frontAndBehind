/**
 * 硬删除功能数据层核验（2026-09-30 浏览器自测配套）
 *
 * 背景：分享管理页新增「硬删除（物理删除）」单条 + 批量接口
 *   DELETE /api/admin/share/hard-delete/:id
 *   POST   /api/admin/share/batch-hard-delete { ids }
 * 服务层 purgeShareRelations 在 destroy({force:true}) 前按 shareId 清理
 *   share_item_map / share_tag_map / share_film_map 三类关联边，
 *   并对「剩余边数=0」的条目连带硬删孤儿 share_item 行。
 *
 * 核验口径（title 非唯一键，同标题存在多条活记录，不能按 title 判残留）：
 *   1) app_log 反查「硬删除」日志拿当时打印的 shareId 前缀
 *   2) share 表按 id 前缀 LIKE 应查不到 → 物理删除生效
 *   3) 三张边表按 shareId 前缀应无残留 → 关联清理生效
 *
 * 运行：node .temp/hard-delete-verify/verify.mjs（须在仓库根执行；mysql2 从 backend app 依赖解析）
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const require = createRequire(resolve(process.cwd(), 'backend/apps/crossPlatformBackend/package.json'))
const mysql = require('mysql2/promise')

// 手动解析 .env.development（脚本在 app 目录外，避免引 dotenv）
const envText = readFileSync(resolve(process.cwd(), 'backend/apps/crossPlatformBackend/.env.development'), 'utf8')
const env = Object.fromEntries(
  envText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const i = l.indexOf('=')
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
  })
)

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.USER_NAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME
})

// 1) 硬删除日志（拿 shareId 前缀；库列名为驼峰 createdAt）
const [logRows] = await conn.query(
  "SELECT id, createdAt, message FROM app_log WHERE message LIKE '%硬删除%' ORDER BY id DESC LIMIT 10"
)
console.log(`[1] app_log 硬删除日志（最近 ${logRows.length} 条）:`)
for (const r of logRows) console.log(`    #${r.id} ${r.createdAt?.toISOString?.() ?? r.createdAt} ${r.message}`)

const shareIds = [...new Set(logRows.map((r) => (r.message.match(/shareId=([0-9a-f]{8})/) ?? [])[1]).filter(Boolean))]
console.log(`[2] 日志中的 shareId 前 8 位: ${JSON.stringify(shareIds)}`)
if (!shareIds.length) {
  console.log('未取到 shareId，终止')
  process.exit(1)
}

// 2) share 表物理删除核验（paranoid 过滤是 Sequelize 层行为，原生 SQL 全量可见）
const likeClause = shareIds.map(() => 'id LIKE ?').join(' OR ')
const [shareRows] = await conn.query(`SELECT id, title, deletedAt FROM share WHERE ${likeClause}`, shareIds)
console.log(`[3] share 表按 shareId 前缀残留（期望 0）: ${shareRows.length}`)
if (shareRows.length) console.log('    ', shareRows)

// 3) 边表残留核验（真实表名：tag 系无下划线 sharetagmap——Sequelize 默认模型名小写；列名为驼峰 shareId）
for (const table of ['share_item_map', 'sharetagmap', 'share_film_map']) {
  const likeClause2 = shareIds.map(() => 'shareId LIKE ?').join(' OR ')
  const [rows] = await conn.query(`SELECT COUNT(*) AS c FROM ${table} WHERE ${likeClause2}`, shareIds)
  console.log(`[4] ${table} 残留（期望 0）: ${rows[0].c}`)
}

// 附加：孤儿条目总数参考值（无边条目；低则说明孤儿连带清理链路健康；列名为驼峰 itemId）
const [orphanItems] = await conn.query(
  'SELECT COUNT(*) AS c FROM share_item i LEFT JOIN share_item_map m ON m.itemId = i.id WHERE m.id IS NULL'
)
console.log(`[附] share_item 孤儿条目总数（参考值，期望低）: ${orphanItems[0].c}`)

await conn.end()
console.log('核验完成')
