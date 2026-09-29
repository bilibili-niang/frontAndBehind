/** 工具：释放 worker 占用的 treeRefresh 状态位（worker 被强杀后的兜底） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
await conn.query(`UPDATE cron_job SET status = 'idle' WHERE id = 'aa3a82c307b04c56bb71d6ec2d4612e5' AND status = 'running'`)
const [r] = await conn.query(`SELECT status FROM cron_job WHERE id = 'aa3a82c307b04c56bb71d6ec2d4612e5'`)
console.log(`treeRefresh status → ${(r as any[])[0].status}`)
await conn.end()
