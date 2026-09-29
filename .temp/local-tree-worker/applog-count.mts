import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const a = await q(`SELECT COUNT(*) AS n FROM app_log`)
console.log(`app_log 精确行数: ${a[0].n}`)
const b = await q(`SELECT MIN(createdAt) AS oldest, MAX(createdAt) AS newest FROM app_log`)
console.log(`跨度: ${String(b[0].oldest).slice(0,19)} ~ ${String(b[0].newest).slice(0,19)}`)
const c = await q(`SELECT COUNT(*) AS n FROM app_log WHERE createdAt < DATE_SUB(NOW(), INTERVAL 7 DAY)`)
console.log(`7 天前的残留行: ${c[0].n}（应为 0）`)
await conn.end()
process.exit(0)
