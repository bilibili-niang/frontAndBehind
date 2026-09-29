/** 附属查询：捞 PAN_115 活链样例（建树可行性实验用，只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [rows] = await conn.query(
  `SELECT id, title, url, extractCode, linkStatus FROM share
   WHERE deletedAt IS NULL AND platform = 'PAN_115' AND linkStatus IN (0,1) AND fileTree IS NULL
   ORDER BY id DESC LIMIT 5`
)
for (const r of rows as any[]) {
  console.log(`- [${r.linkStatus}] ${String(r.title).slice(0, 30)} | ${r.url} | 码:${r.extractCode ?? '-'}`)
}
await conn.end()
