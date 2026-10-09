/** metaMatchStatus 列 DDL + 存量回填（幂等）。跑法同 import-run.mts。 */
import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  connectTimeout: 15000,
})

const [cols] = await conn.query(
  `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
   WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'share' AND COLUMN_NAME = 'metaMatchStatus'`,
  [process.env.DATABASE_NAME],
)
if ((cols as any[]).length === 0) {
  await conn.query(
    `ALTER TABLE share ADD COLUMN metaMatchStatus VARCHAR(16) NOT NULL DEFAULT 'unmatched'
     COMMENT '刮削匹配状态: unmatched=未刮削/matched=API匹配成功/not_found=查过无结果' AFTER manualMatch`,
  )
  console.log('DDL: metaMatchStatus 列已添加')
} else {
  console.log('DDL: metaMatchStatus 列已存在，跳过')
}

const [r1] = await conn.query(
  `UPDATE share SET metaMatchStatus='not_found'
   WHERE tmdbMeta IS NOT NULL AND JSON_EXTRACT(tmdbMeta, '$.notFound') = true AND metaMatchStatus <> 'not_found'`,
)
console.log('回填 not_found:', (r1 as any).affectedRows)

const [r2] = await conn.query(
  `UPDATE share SET metaMatchStatus='matched'
   WHERE tmdbMeta IS NOT NULL
     AND (JSON_EXTRACT(tmdbMeta, '$.notFound') IS NULL OR JSON_EXTRACT(tmdbMeta, '$.notFound') = false)
     AND metaMatchStatus <> 'matched'`,
)
console.log('回填 matched:', (r2 as any).affectedRows)

const [stats] = await conn.query(
  `SELECT metaMatchStatus, COUNT(*) n FROM share WHERE deletedAt IS NULL GROUP BY metaMatchStatus`,
)
console.log('当前分布:', JSON.stringify((stats as any[]).map(r => ({ status: r.metaMatchStatus, n: Number(r.n) }))))

await conn.end()
