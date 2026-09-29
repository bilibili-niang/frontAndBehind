import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string) => (await conn.query(sql))[0] as any[]
const a = await q(`SELECT COUNT(*) AS n FROM share WHERE platform = 'PAN_115'`)
console.log(`PAN_115 表内剩余: ${a[0].n} 行`)
const b = await q(`SELECT COUNT(*) AS n FROM share`)
console.log(`share 表全量剩余: ${b[0].n} 行`)
const c = await q(`SELECT COUNT(*) AS n FROM share_item_map sim LEFT JOIN share s ON s.id = sim.shareId WHERE s.id IS NULL`)
console.log(`孤儿 item 边（指向已删资源）: ${c[0].n} 条`)
await conn.end()
