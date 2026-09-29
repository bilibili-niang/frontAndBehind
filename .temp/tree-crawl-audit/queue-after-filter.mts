/** 附属查询：noTree 队列按平台白名单过滤后的余量（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [rows] = await conn.query(
  `SELECT platform, COUNT(*) AS n FROM share
   WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL
   GROUP BY platform ORDER BY n DESC`
)
let treeCapable = 0, total = 0
for (const r of rows as any[]) {
  const cap = ['ALIYUN', 'BAIDU', 'QUARK'].includes(r.platform)
  if (cap) treeCapable += r.n
  total += r.n
  console.log(`- ${r.platform}: ${r.n}${cap ? ' ← 可建树' : ''}`)
}
console.log(`合计 ${total}，白名单后（可建树）: ${treeCapable}`)
await conn.end()
