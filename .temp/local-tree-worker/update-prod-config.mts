/** 更新生产 treeRefresh 任务行 config 为显式新参数（幂等，只 UPDATE 该行） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
await conn.query(
  `UPDATE cron_job SET config = ? WHERE id = 'aa3a82c307b04c56bb71d6ec2d4612e5'`,
  [JSON.stringify({ enableStaleRefresh: true, staleDays: 10 })]
)
const [r] = await conn.query(`SELECT enabled, config, description FROM cron_job WHERE id = 'aa3a82c307b04c56bb71d6ec2d4612e5'`)
console.log(`生产 treeRefresh 行：enabled=${r[0].enabled} config=${r[0].config}`)
await conn.end()
process.exit(0)
