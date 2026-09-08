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
const [cols] = await conn.query('SHOW COLUMNS FROM cron_log') as any[]
console.log('cron_log 列:', cols.map((c: any) => c.Field).join(', '))
await conn.end()
