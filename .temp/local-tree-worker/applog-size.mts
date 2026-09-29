/** app_log 体积核查 + 全库大表排行（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
console.log('=== 全库表体积 TOP10 ===')
const tables = await q(`SELECT table_name, table_rows, ROUND(t.DATA_LENGTH/1024/1024,1) AS data_mb, ROUND(t.INDEX_LENGTH/1024/1024,1) AS idx_mb, ROUND((t.DATA_LENGTH+t.INDEX_LENGTH)/1024/1024,1) AS total_mb FROM information_schema.tables t WHERE table_schema = DATABASE() ORDER BY t.DATA_LENGTH+t.INDEX_LENGTH DESC LIMIT 10`)
for (const t of tables) console.log(`- ${t.TABLE_NAME}: ${t.total_mb}MB（数据 ${t.data_mb} + 索引 ${t.idx_mb}）rows≈${t.TABLE_ROWS}`)
const a = await q(`SELECT COUNT(*) AS n, MIN(createdAt) AS oldest, MAX(createdAt) AS newest FROM app_log`)
console.log(`\n=== app_log 实况 ===`)
console.log(`- 行数: ${a[0].n}`)
console.log(`- 时间跨度: ${String(a[0].oldest).slice(0,19)} ~ ${String(a[0].newest).slice(0,19)}`)
const byLevel = await q(`SELECT level, COUNT(*) AS n FROM app_log GROUP BY level ORDER BY n DESC`)
for (const l of byLevel) console.log(`- level=${l.level}: ${l.n}`)
const byDay = await q(`SELECT DATE(createdAt) AS d, COUNT(*) AS n FROM app_log GROUP BY DATE(createdAt) ORDER BY d DESC LIMIT 7`)
console.log(`- 最近 7 天写入量:`)
for (const d of byDay) console.log(`  ${d.d}: ${d.n}`)
await conn.end()
process.exit(0)
