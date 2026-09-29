import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [u] = await conn.query(
  `UPDATE cron_job SET config = JSON_SET(COALESCE(config, '{}'), '$.appLogMaxSizeMB', 40, '$.appLogTargetSizeMB', 15)
   WHERE type = 'dataClean' AND enabled = 1`
)
console.log(`UPDATE affectedRows=${u.affectedRows}`)
const [cfg] = await conn.query(`SELECT id, config FROM cron_job WHERE type = 'dataClean' AND enabled = 1`)
for (const c of cfg as any[]) console.log(`dataClean config=${JSON.stringify(c.config)}`)
const [opt] = await conn.query(`OPTIMIZE TABLE app_log`)
for (const o of opt as any[]) console.log(`OPTIMIZE: ${o.Table} ${o.Op} ${o.Msg_type} ${String(o.Msg_text).slice(0, 60)}`)
await conn.end()
process.exit(0)
