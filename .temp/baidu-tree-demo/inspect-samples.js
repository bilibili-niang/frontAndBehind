/**
 * 查 DB 百度链接提取码分布 + 捞带码样本
 * 运行：cd backend/apps/crossPlatformBackend && node ../../../../.temp/baidu-tree-demo/inspect-samples.js
 */
const path = require('node:path')
const { createRequire } = require('node:module')
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })

  // 提取码分布
  const [dist] = await conn.query(
    `SELECT platform,
            SUM(extractCode IS NOT NULL AND extractCode != '') AS withCode,
            SUM(extractCode IS NULL OR extractCode = '') AS noCode,
            COUNT(*) AS total
     FROM share WHERE deletedAt IS NULL GROUP BY platform`)
  console.table(dist)

  // 百度带码样本（金标准：能 verify）
  const [baiduWithCode] = await conn.query(
    `SELECT id, url, extractCode, linkStatus, searchQuery, LEFT(linkCheckReason, 40) AS reason
     FROM share WHERE platform = 'BAIDU' AND deletedAt IS NULL
       AND extractCode IS NOT NULL AND extractCode != ''
     ORDER BY linkStatus = 1 DESC, createdAt DESC LIMIT 5`)
  console.log(`\n百度带码样本 ${baiduWithCode.length} 条：`)
  console.table(baiduWithCode)

  // 百度无码但 linkStatus=1（可能实际不需码）
  const [baiduValid] = await conn.query(
    `SELECT id, url, extractCode, linkStatus, LEFT(linkCheckReason, 40) AS reason
     FROM share WHERE platform = 'BAIDU' AND deletedAt IS NULL AND linkStatus = 1
     ORDER BY createdAt DESC LIMIT 5`)
  console.log(`\n百度 linkStatus=1 样本 ${baiduValid.length} 条：`)
  console.table(baiduValid)

  await conn.end()
}
main().catch(e => { console.error('失败:', e.message); process.exit(1) })
