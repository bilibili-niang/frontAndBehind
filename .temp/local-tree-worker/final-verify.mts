import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const r1 = await q(`SELECT COUNT(*) AS n FROM share WHERE platform = 'PAN_115'`)
console.log(`PAN_115 剩余: ${r1[0].n} 行`)
const r2 = await q(`SELECT COUNT(*) AS n FROM share_item_map sim LEFT JOIN share s ON s.id = sim.shareId WHERE s.id IS NULL`)
console.log(`孤儿 item 边: ${r2[0].n} 条`)
const r3 = await q(`SELECT COUNT(*) AS n FROM share`)
console.log(`share 全量剩余: ${r3[0].n} 行`)
const r4 = await q(`SELECT platform, COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL GROUP BY platform ORDER BY n DESC LIMIT 6`)
console.log(`无树队列新构成（115 已除名）:`)
for (const r of r4 as any[]) console.log(`  - ${r.platform}: ${r.n}`)
await conn.end()
process.exit(0)
