/**
 * 查 app_log 表最近日志（trace 级只落库不进 stdout，用它排查 PanCrawl/TmdbMeta 链路）
 * 用法：npx tsx Z:/frontAndBehind/.temp/query-app-log.ts <关键词> [条数] [小时窗口]
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

async function main() {
  const keyword = process.argv[2] || ''
  const limit = Number(process.argv[3] || 40)
  const hours = Number(process.argv[4] || 2)

  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    charset: 'utf8mb4'
  })

  // ⚠️ app_log.createdAt 落库比真实时间慢 ~8h（时区坑，见 memory server-db-timezone-utc8）——窗口 +8 补偿
  const [rows] = await conn.query(
    `SELECT level, message, createdAt FROM app_log
     WHERE createdAt >= DATE_SUB(NOW(), INTERVAL ${Number(hours) + 8} HOUR)
       ${keyword ? `AND message LIKE ${mysql.escape(`%${keyword}%`)}` : ''}
     ORDER BY createdAt DESC LIMIT ${Number(limit)}`
  ) as any[]

  for (const r of (rows as any[]).reverse()) {
    console.log(`[${String(r.createdAt).slice(11, 19)}] ${String(r.level).padEnd(5)} ${String(r.message).slice(0, 260)}`)
  }
  console.log(`--- 共 ${(rows as any[]).length} 条（近 ${hours}h，关键词 "${keyword}"）`)
  await conn.end()
}

void main()
