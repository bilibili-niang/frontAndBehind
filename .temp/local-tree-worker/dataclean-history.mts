import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [r] = await conn.query(`SELECT status, message, createdAt FROM cron_log WHERE jobType = 'dataClean' ORDER BY createdAt DESC LIMIT 6`)
for (const x of r as any[]) console.log(`- [${String(x.createdAt).slice(5, 16)}] ${x.status} ${String(x.message).slice(0, 150)}`)
await conn.end()
process.exit(0)
