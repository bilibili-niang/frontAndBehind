/** 附属查询：对比生产两行 treeRefresh 的 name 十六进制与创建时间（定位 seed 幂等失效原因，只读） */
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
  `SELECT id, name, HEX(name) AS nameHex, enabled, runCount, config, createdAt, createdBy
   FROM cron_job WHERE type = 'treeRefresh' ORDER BY createdAt`
)
for (const r of rows as any[]) {
  console.log(`- id=${r.id}`)
  console.log(`  name="${r.name}" hex=${r.nameHex}`)
  console.log(`  enabled=${r.enabled} runCount=${r.runCount} createdBy=${r.createdBy} createdAt=${String(r.createdAt).slice(0, 19)}`)
  console.log(`  config=${JSON.stringify(r.config)}`)
}
await conn.end()
