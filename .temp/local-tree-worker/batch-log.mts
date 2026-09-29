/** 附属查询：本地批次 69141f0a 的逐条日志（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [rows] = await conn.query(`SELECT message, createdAt FROM app_log WHERE message LIKE '%69141f0a%' ORDER BY id DESC LIMIT 5`)
for (const r of rows as any[]) console.log(`- [${String(r.createdAt).slice(5, 19)}] ${String(r.message).slice(0, 140)}`)
if ((rows as any[]).length === 0) console.log('- 该批次在 app_log 无任何日志（本地进程双写未生效或批次未动）')
await conn.end()
