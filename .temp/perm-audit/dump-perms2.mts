import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USERNAME ?? 'root',
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})

const q = async (label: string, sql: string) => {
  try {
    const [rows] = await conn.query(sql)
    console.log(`\n===== ${label} =====`)
    console.log(JSON.stringify(rows))
  } catch (e: any) { console.log(`\n===== ${label} ERROR: ${e.message}`) }
}

await q('user_roles', `SELECT * FROM user_roles`)
await q('permissions schema', `SHOW COLUMNS FROM permissions`)
await q('permissions all', `SELECT * FROM permissions`)
await conn.end()
