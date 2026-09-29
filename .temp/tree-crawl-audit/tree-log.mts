/** 附属查询：生产 treeRefresh 启用行最近执行日志（每批实际处理量，只读） */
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
const [rows] = await conn.query(
  `SELECT jobName, triggerType, status, message, createdAt
   FROM cron_log WHERE jobId = 'aa3a82c307b04c56bb71d6ec2d4612e5'
   ORDER BY createdAt DESC LIMIT 8`
)
for (const r of rows as any[]) {
  console.log(`- [${String(r.createdAt).slice(5, 19)}] ${r.status}(${r.triggerType}) ${String(r.message).slice(0, 180)}`)
}
await conn.end()
