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
// tmdbMeta 覆盖率与 genres 取值样本
const [cov] = await conn.query(`SELECT COUNT(*) AS total, SUM(tmdbMeta IS NOT NULL) AS withTmdb, SUM(fileTree IS NOT NULL) AS withTree FROM share WHERE deletedAt IS NULL`)
console.log('覆盖率:', JSON.stringify(cov))
const [genres] = await conn.query(`SELECT JSON_EXTRACT(tmdbMeta, '$.genres') g, JSON_EXTRACT(tmdbMeta, '$.mediaType') mt, COUNT(*) c FROM share WHERE deletedAt IS NULL AND tmdbMeta IS NOT NULL GROUP BY g, mt ORDER BY c DESC LIMIT 12`)
console.log('genres×mediaType 分布:', JSON.stringify(genres))
// fileTree 扩展名样本
const [ext] = await conn.query(`SELECT SUBSTRING_INDEX(name, '.', -1) ext, COUNT(*) c FROM share, JSON_TABLE(fileTree, '$.tree.name' VARCHAR(200) name) t WHERE 1=0 GROUP BY ext`)
console.log('扩展名(空实现跳过)')
await conn.end()
