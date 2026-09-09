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

const [tables] = await conn.query(`SHOW TABLES`)
const key = Object.keys((tables[0] as object))[0]
const all = (tables as any[]).map(r => r[key])
console.log('ALL TABLES:', all.filter((t: string) => /user|role|perm|menu/i.test(t)))

const q = async (label: string, sql: string) => {
  try {
    const [rows] = await conn.query(sql)
    console.log(`\n===== ${label} =====`)
    console.log(JSON.stringify(rows))
  } catch (e: any) { console.log(`\n===== ${label} ERROR: ${e.message}`) }
}

await q('user table', `SELECT * FROM user`)
await q('roles', `SELECT * FROM roles`)
await q('permissions', `SELECT id, code, name, type FROM permissions`)
await q('role_permissions', `SELECT * FROM role_permissions`)
await q('menus', `SELECT id, name, path, permission, sort, hidden FROM menus ORDER BY sort`)
await conn.end()
