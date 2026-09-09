/** 验证步骤2：查库确认找回任务是否回填了码 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`SELECT id, title, extractCode, linkCheckReason, updatedAt FROM share WHERE id='b538a47f8e99413582c01d0a03fc6135'`)
console.log(JSON.stringify(rows[0], null, 2))
await conn.end()
