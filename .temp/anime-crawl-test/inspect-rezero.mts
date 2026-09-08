/** 核对「从零开始」任务的入库明细（fileCount/totalSize 在 fileTree JSON 内） */
const { default: mysql } = await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME
})
const [shares] = await conn.query(
  `SELECT title, platform, linkStatus, searchQuery,
          JSON_EXTRACT(fileTree, '$.fileCount') AS fileCount,
          JSON_EXTRACT(fileTree, '$.totalSize') AS totalSize,
          JSON_EXTRACT(fileTree, '$.tree.name') AS rootName,
          createdAt
   FROM share WHERE taskId = ? ORDER BY createdAt DESC`,
  ['664fdb507f7243c480ae14740ba653ca']
) as any[]
console.log(`share 表入库 ${shares.length} 条：`)
for (const s of shares as any[]) {
  const sizeGB = s.totalSize ? (Number(s.totalSize) / 1024 ** 3).toFixed(1) : '?'
  console.log(`- ${s.title} | ${s.platform} | 链接状态=${s.linkStatus} | 文件数=${s.fileCount} | ${sizeGB}GB | 根目录=${String(s.rootName).replace(/^"|"$/g, '').slice(0, 50)}`)
}
await conn.end()
