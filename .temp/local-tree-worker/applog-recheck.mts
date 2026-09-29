import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const st = await q(`SHOW TABLE STATUS LIKE 'app_log'`)
console.log(`app_log 实际: rows=${st[0].Rows} data=${(st[0].Data_length/1024/1024).toFixed(1)}MB idx=${(st[0].Index_length/1024/1024).toFixed(1)}MB`)
const cfg = await q(`SELECT id, name, enabled, config FROM cron_job WHERE type = 'dataClean'`)
for (const c of cfg as any[]) console.log(`dataClean 行: id=${c.id.slice(0,8)} name=${c.name} enabled=${c.enabled} config=${c.config}`)
await conn.end()
process.exit(0)
