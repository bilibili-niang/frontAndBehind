/**
 * 生产库 admin_project 只读审计：统计各表文本列中 `t14d_` 前缀残留行数。
 * 只读 SELECT，不写任何数据。凭据来自 backend/apps/crossPlatformBackend/.env.development。
 * 运行：在 backend/apps/crossPlatformBackend 目录执行 node ../../.temp/t14d-audit/audit.mjs
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const mysql = require('mysql2/promise')
const dotenv = require('dotenv')

dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })

const db = 'admin_project'
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: db
})

/** 排除超大日志表，避免 LIKE 全表扫描拖垮共享实例 */
const SKIP = new Set(['app_log', 'illegal_request'])

try {
  const [tables] = await conn.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? AND table_type='BASE TABLE' ORDER BY table_name",
    [db]
  )
  const results = []
  for (const row of tables) {
    const t = row.t
    if (SKIP.has(t)) continue
    const [cols] = await conn.query(
      "SELECT column_name AS c, data_type AS d FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND data_type IN ('char','varchar','text','mediumtext','longtext')",
      [db, t]
    )
    if (!cols.length) continue
    const where = cols.map((c) => `\`${c.c}\` LIKE 't14d\\_%'`).join(' OR ')
    const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${db}\`.\`${t}\` WHERE ${where}`)
    if (Number(n) > 0) results.push({ table: t, count: Number(n) })
  }
  console.log(JSON.stringify({ database: db, tablesScanned: tables.length, residuals: results }, null, 2))
} finally {
  await conn.end()
}
