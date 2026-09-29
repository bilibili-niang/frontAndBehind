/** 附属查询：本地连接的 admin_project 是否实时生产库（app_log 最新写入时间判断，只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME })
const [log] = await conn.query(`SELECT MAX(createdAt) AS latest, COUNT(*) AS n FROM app_log`)
console.log(`app_log 最新写入: ${(log as any)[0].latest}（共 ${(log as any)[0].n} 条；当前本地时间 ${new Date().toLocaleString()}）`)
const [cj] = await conn.query(`SELECT COUNT(*) AS n FROM cron_job`)
console.log(`cron_job 行数: ${(cj as any)[0].n}`)
await conn.end()
