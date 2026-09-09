/** 只读核验：找回码与补树是否已落远程库 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
console.log(`连接库: ${process.env.DATABASE_NAME}@${process.env.DATABASE_HOST}`)

const [found]: any = await conn.query(`
  SELECT id, title, extractCode,
         JSON_EXTRACT(fileTree, '$.fileCount') AS fileCount,
         JSON_EXTRACT(fileTree, '$.probedAt') AS probedAt,
         updatedAt
  FROM share
  WHERE deletedAt IS NULL AND platform = 'QUARK'
    AND id IN ('b538a47f', '854f251f') OR (platform='QUARK' AND extractCode IN ('Zima','5PM5'))`)
console.log('\n=== 找回的码（远程库实查） ===')
for (const r of found) console.log(`[${r.id.slice(0,8)}] ${r.title} | 码=${r.extractCode} | 树fileCount=${r.fileCount} | probedAt=${r.probedAt} | updatedAt=${r.updatedAt}`)

const [tree]: any = await conn.query(`
  SELECT COUNT(*) AS n FROM share
  WHERE deletedAt IS NULL AND platform='QUARK' AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL`)
console.log(`\n夸克有树总数（远程库）：${tree[0].n}（处理前 143）`)

const [remain]: any = await conn.query(`
  SELECT COUNT(*) AS n FROM share
  WHERE deletedAt IS NULL AND platform='QUARK'
    AND (fileTree IS NULL OR JSON_EXTRACT(fileTree,'$.tree') IS NULL) AND linkStatus=1`)
console.log(`无树活链剩余：${remain[0].n}（处理前 12）`)
await conn.end()
