import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [r] = await conn.query(`SELECT COUNT(*) AS n FROM share WHERE platform='PAN_115' AND deletedAt IS NULL`)
console.log(`PAN_115 剩余: ${(r as any[])[0].n}（第一批完成后为 5117）`)
await conn.end()
