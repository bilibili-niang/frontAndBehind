/**
 * 止血脚本：分享列表接口 Out of sort memory——调大 MySQL 全局 sort_buffer_size（256KB → 4MB）
 * 并核对 share 表索引现状（为加索引治本做依据）。用后即删或留档均可。
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-foreign-movie-demo/fix-sort-buffer.mts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
require('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })

const req = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
const mysql = req('mysql2/promise')

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME
})

const [before] = await conn.query("SHOW VARIABLES LIKE 'sort_buffer_size'")
console.log('修改前:', JSON.stringify(before))

// 全局调大（新连接生效；动态变量无需重启）
await conn.query('SET GLOBAL sort_buffer_size = 4194304')
const [after] = await conn.query("SHOW GLOBAL VARIABLES LIKE 'sort_buffer_size'")
console.log('修改后(GLOBAL):', JSON.stringify(after))

// share 表行数与索引现状（治本依据）
const [rows] = await conn.query("SELECT COUNT(*) AS c FROM share WHERE deletedAt IS NULL")
console.log('share 行数:', (rows as any[])[0].c)
const [indexes] = await conn.query("SHOW INDEX FROM share")
const idxNames = [...new Set((indexes as any[]).map(r => r.Key_name))]
console.log('现有索引:', idxNames.join(', '))

// 治本：viewCount 排序走索引，避免 ORDER BY 把大 JSON 行塞进 sort buffer
// （idx_share_status_createdAt 已覆盖 createdAt 排序，viewCount 缺位）
try {
  await conn.query('ALTER TABLE share ADD INDEX idx_share_status_viewCount (status, viewCount)')
  console.log('索引已创建: idx_share_status_viewCount')
} catch (e: any) {
  console.log('索引创建跳过:', String(e?.message).slice(0, 120))
}
const [verify] = await conn.query(
  "EXPLAIN SELECT id FROM share WHERE status = 0 AND sourceType = 'crawl' ORDER BY viewCount DESC LIMIT 20"
)
console.log('EXPLAIN:', JSON.stringify((verify as any[]).map(r => ({ key: r.key, extra: String(r.Extra).slice(0, 60) }))))

await conn.end()
