/** 附属查询：shareMaintain 开启后首批「30 天零访问下架」命中量预估（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const req = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend/apps/crossPlatformBackend/.env') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME })
const [rows] = await conn.query(
  `SELECT COUNT(*) AS n FROM share
   WHERE status = 1 AND viewCount = 0
     AND createdAt < DATE_SUB(NOW(), INTERVAL 30 DAY) AND deletedAt IS NULL`
)
console.log(`30天零访问待下架命中: ${(rows as any)[0].n} 条`)
const [total] = await conn.query(`SELECT COUNT(*) AS n FROM share WHERE status = 1 AND deletedAt IS NULL`)
console.log(`当前上架总量: ${(total as any)[0].n} 条`)
await conn.end()
