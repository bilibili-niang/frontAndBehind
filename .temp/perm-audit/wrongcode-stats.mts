import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USERNAME ?? 'root', password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})
// 错码嫌疑池：有码 + 链接失效（错码会让带码探测误标失效）
const [rows] = await conn.query(`
  SELECT platform, COUNT(*) AS cnt
  FROM share
  WHERE deletedAt IS NULL AND extractCode IS NOT NULL AND extractCode <> ''
    AND linkStatus = 2
  GROUP BY platform`)
console.log('有码+失效(错码嫌疑):', JSON.stringify(rows))
await conn.end()
