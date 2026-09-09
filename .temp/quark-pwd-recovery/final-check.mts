/** 验证步骤3：整库终态核对 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [quark]: any = await conn.query(`
  SELECT COUNT(*) AS total,
         SUM(extractCode IS NOT NULL AND extractCode != '') AS hasCode,
         SUM(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL) AS hasTree
  FROM share WHERE deletedAt IS NULL AND platform='QUARK'`)
const q = quark[0]
console.log(`夸克: 总 ${q.total} | 有码 ${q.hasCode} | 有树 ${q.hasTree}（历史基线: 有树143）`)
const [baidu]: any = await conn.query(`
  SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND linkStatus=1
    AND (extractCode IS NULL OR extractCode='')`)
console.log(`百度无码活链（存量不变应仍为31）: ${baidu[0].n}`)
await conn.end()
