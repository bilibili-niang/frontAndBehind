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
const [rows] = await conn.query(
  'SELECT jobName, status, message, errorMessage, duration, createdAt FROM cron_log WHERE message LIKE ? OR message LIKE ? ORDER BY createdAt DESC LIMIT 10',
  ['%468797a3%', '%从零开始%']
) as any[]
for (const r of rows) {
  console.log(`--- ${new Date(r.createdAt).toLocaleString()} [${r.jobName}] status=${r.status} duration=${r.duration}ms`)
  console.log('message:', r.message)
  if (r.errorMessage) console.log('errorMessage:', r.errorMessage)
}
await conn.end()
