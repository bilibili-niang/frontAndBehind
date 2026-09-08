/** 只读补充：无码百度链接的 linkStatus 分布 + 有无 accessPwd 探测字段 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`
  SELECT linkStatus, COUNT(*) AS n FROM share
  WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode = '') AND url LIKE '%pan.baidu.com%'
  GROUP BY linkStatus
`)
console.log('=== 无码百度·linkStatus 分布 ===')
for (const r of rows) console.log(`linkStatus=${r.linkStatus} : ${r.n} 条`)
const [recent]: any = await conn.query(`
  SELECT DATE(createdAt) AS d, COUNT(*) AS n FROM share
  WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode = '') AND url LIKE '%pan.baidu.com%'
  GROUP BY DATE(createdAt) ORDER BY d DESC LIMIT 10
`)
console.log('\n=== 无码百度·按日期分布 ===')
for (const r of recent) console.log(`${r.d} : ${r.n} 条`)
await conn.end()
