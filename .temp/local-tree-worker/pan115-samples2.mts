/** 捞 linkStatus=1 的 PAN_115 活链样例（含带提取码的），只读 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const [withPwd] = await conn.query(`SELECT url, extractCode, title FROM share WHERE deletedAt IS NULL AND platform='PAN_115' AND linkStatus=1 AND extractCode IS NOT NULL AND extractCode != '' ORDER BY id DESC LIMIT 2`)
const [noPwd] = await conn.query(`SELECT url, extractCode, title FROM share WHERE deletedAt IS NULL AND platform='PAN_115' AND linkStatus=1 AND (extractCode IS NULL OR extractCode='') ORDER BY id DESC LIMIT 2`)
console.log('=== 带提取码活链 ===')
for (const r of withPwd as any[]) console.log(`- ${String(r.title).slice(0,24)} | ${r.url} | 码:${r.extractCode}`)
console.log('=== 无提取码活链 ===')
for (const r of noPwd as any[]) console.log(`- ${String(r.title).slice(0,24)} | ${r.url}`)
await conn.end()
