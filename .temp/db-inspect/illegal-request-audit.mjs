/**
 * illegal_request 表远程审计脚本（只读）
 * 用法：cd backend/apps/crossPlatformBackend && node ../../../.temp/illegal-request-audit.mjs
 */
import { createRequire } from 'module'
import fs from 'fs'
import path from 'path'

const require = createRequire('z:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require('mysql2/promise')

// 手动解析 .env（避免依赖 dotenv 路径）
const envFile = path.resolve('z:/frontAndBehind/backend/apps/crossPlatformBackend/.env')
const env = {}
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !line.trim().startsWith('#')) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.USER_NAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME,
  connectTimeout: 8000
})

const q = async (sql) => (await conn.query(sql))[0]

console.log('=== 总量 ===')
console.log(await q('SELECT COUNT(*) AS total FROM illegal_request'))

console.log('\n=== 时间范围 ===')
console.log(await q('SELECT MIN(createdAt) AS earliest, MAX(createdAt) AS latest FROM illegal_request'))

console.log('\n=== 按天分布（top 15）===')
console.log(await q(`SELECT DATE(createdAt) AS day, COUNT(*) AS c FROM illegal_request GROUP BY day ORDER BY c DESC LIMIT 15`))

console.log('\n=== 按 path top 20 ===')
console.log(await q(`SELECT path, COUNT(*) AS c FROM illegal_request GROUP BY path ORDER BY c DESC LIMIT 20`))

console.log('\n=== 按 IP top 10 ===')
console.log(await q(`SELECT ip, COUNT(*) AS c FROM illegal_request GROUP BY ip ORDER BY c DESC LIMIT 10`))

console.log('\n=== 按 method/statusCode/level ===')
console.log(await q(`SELECT method, statusCode, level, COUNT(*) AS c FROM illegal_request GROUP BY method, statusCode, level ORDER BY c DESC LIMIT 15`))

console.log('\n=== reason 分布 top 10 ===')
console.log(await q(`SELECT LEFT(reason, 60) AS r, COUNT(*) AS c FROM illegal_request GROUP BY r ORDER BY c DESC LIMIT 10`))

console.log('\n=== 样例记录 3 条（含 headers/payload 截断）===')
const samples = await q(`SELECT ip, method, path, statusCode, level, reason, LEFT(headers, 200) AS h, LEFT(payload, 200) AS p, userAgent, createdAt FROM illegal_request ORDER BY createdAt DESC LIMIT 3`)
for (const s of samples) console.log(JSON.stringify(s, null, 1))

await conn.end()
