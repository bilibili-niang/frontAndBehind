/** 挑样本：linkStatus=1、无提取码的百度链接（优先"从零开始"批次，标题可辨识） */
const { default: dotenv } = await import('file:///R:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///R:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`
  SELECT id, title, url, searchQuery, createdAt FROM share
  WHERE deletedAt IS NULL
    AND (extractCode IS NULL OR extractCode = '')
    AND url LIKE '%pan.baidu.com%'
    AND linkStatus = 1
  ORDER BY createdAt DESC LIMIT 15
`)
console.log('=== 候选样本（活着 & 无码 & 百度） ===')
for (const r of rows) {
  console.log(`${r.url}\n    title=${r.title.slice(0, 40)} | q=${(r.searchQuery || '').slice(0, 30)} | ${r.createdAt}`)
}
await conn.end()
