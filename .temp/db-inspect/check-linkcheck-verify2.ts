import path from 'node:path'
import { createRequire } from 'node:module'
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
const mysql = backendRequire('mysql2/promise')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
async function main() {
  const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME })
  const [rows] = await conn.query(`SELECT createdAt, category, level, LEFT(message, 160) AS msg FROM app_log WHERE message LIKE '%ShareLinkCheck%' ORDER BY createdAt DESC LIMIT 6`)
  for (const r of rows.reverse()) console.log(`[${r.category}/${r.level}] ${r.msg}`)
  await conn.end()
}
main().catch(e => { console.error(e); process.exit(1) })
