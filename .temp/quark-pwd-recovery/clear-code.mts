/** 实验步骤1：临时清空 b538a47f 的提取码（验证后由找回任务回填，原码 Zima 可手工恢复） */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [before]: any = await conn.query(`SELECT id, title, extractCode FROM share WHERE id='b538a47f' OR id LIKE 'b538a47f%'`)
console.log('清空前:', JSON.stringify(before[0]))
await conn.query(`UPDATE share SET extractCode = NULL WHERE id = ?`, [before[0].id])
const [after]: any = await conn.query(`SELECT id, extractCode, JSON_EXTRACT(fileTree,'$.tree') AS tree FROM share WHERE id = ?`, [before[0].id])
console.log('清空后:', JSON.stringify(after[0]))
await conn.end()
