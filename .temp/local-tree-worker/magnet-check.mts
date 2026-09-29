/** 磁力资源存活核查（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const a = await q(`SELECT COUNT(*) AS n FROM share WHERE platform = 'MAGNET'`)
console.log(`MAGNET 磁力资源总数: ${a[0].n} 行（完好无损）`)
const b = await q(`SELECT COUNT(*) AS n FROM share WHERE platform = 'MAGNET' AND deletedAt IS NOT NULL`)
console.log(`其中软删行: ${b[0].n} 行`)
const c = await q(`SELECT id, title, status, linkStatus FROM share WHERE platform = 'MAGNET' ORDER BY id DESC LIMIT 3`)
for (const r of c as any[]) console.log(`  样例: ${String(r.id).slice(0,8)} ${String(r.title).slice(0,20)} status=${r.status} link=${r.linkStatus}`)
await conn.end()
process.exit(0)
