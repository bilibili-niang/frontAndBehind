/** S5 前置：存量无树可救目标集分析 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const HAS_TREE = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`
const [rows]: any = await conn.query(`
  SELECT platform, linkStatus,
         (extractCode IS NOT NULL AND extractCode != '') AS hasCode,
         COUNT(*) AS n
  FROM share
  WHERE deletedAt IS NULL AND sourceType='crawl' AND NOT ${HAS_TREE}
  GROUP BY platform, linkStatus, hasCode ORDER BY platform, linkStatus`)
console.log('=== 无树资源分布（平台/链接状态/有无码） ===')
for (const r of rows) console.log(`${r.platform.padEnd(8)} linkStatus=${r.linkStatus} 有码=${r.hasCode ? 'Y' : 'N'} → ${r.n}`)
await conn.end()
