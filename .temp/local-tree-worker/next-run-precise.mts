import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000, dateStrings: true })
const [r] = await conn.query(`SELECT NOW() AS nowSrv, lastRunAt, nextRunAt, TIMESTAMPDIFF(MINUTE, NOW(), nextRunAt) AS nextInMin FROM cron_job WHERE type='treeRefresh' AND enabled=1`)
const x = r[0]
console.log(`服务器 NOW: ${x.nowSrv}`)
console.log(`lastRunAt: ${x.lastRunAt}`)
console.log(`nextRunAt: ${x.nextRunAt}（${x.nextInMin} 分钟后）`)
await conn.end()
process.exit(0)
