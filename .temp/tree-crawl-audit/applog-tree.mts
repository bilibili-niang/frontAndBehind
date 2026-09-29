/** 附属查询：生产 app_log 里 ShareFileTree 任务完成日志（每批实际消化量，只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME, connectTimeout: 10_000,
})
const [one] = await conn.query(`SELECT * FROM app_log ORDER BY id DESC LIMIT 1`)
const cols = Object.keys((one as any[])[0] || {})
const msgCol = cols.find(c => /message|content|log|msg/i.test(c)) || cols[1]
console.log(`app_log 列：${cols.join(', ')}\n用消息列：${msgCol}\n`)
const [rows] = await conn.query(
  `SELECT * FROM app_log WHERE ${msgCol} LIKE '%ShareFileTree%任务完成%' OR ${msgCol} LIKE '%TreeRefreshJob%批%'
   ORDER BY id DESC LIMIT 8`
)
for (const r of rows as any[]) {
  console.log(`- [${String(r.createdAt).slice(5, 19)}] ${String((r as any)[msgCol]).slice(0, 200)}`)
}
if ((rows as any[]).length === 0) console.log('- 无匹配日志')
await conn.end()
