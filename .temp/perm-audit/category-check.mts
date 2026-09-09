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

const [cats] = await conn.query('SELECT id, name, slug, `order` FROM `shareCategory` WHERE deletedAt IS NULL ORDER BY `order`')
console.log('现有分类:', JSON.stringify(cats))

const [dist] = await conn.query(`
  SELECT c.name, COUNT(s.id) AS cnt FROM \`shareCategory\` c
  LEFT JOIN share s ON s.categoryId = c.id AND s.deletedAt IS NULL
  WHERE c.deletedAt IS NULL GROUP BY c.id ORDER BY cnt DESC`)
console.log('各分类资源数:', JSON.stringify(dist))

const [shareCols] = await conn.query('SHOW COLUMNS FROM share')
console.log('share 字段:', (shareCols as any[]).map(c => c.Field).join(', '))

const [cnt] = await conn.query("SELECT COUNT(*) AS uncategorized FROM share WHERE deletedAt IS NULL AND (categoryId IS NULL OR categoryId = '')")
console.log('未挂分类的资源:', JSON.stringify(cnt))

await conn.end()
