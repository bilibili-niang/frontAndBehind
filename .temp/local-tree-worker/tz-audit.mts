/** 时区口径审计：同一时刻写入的 cron_log(Sequelize) vs app_log(原生mysql2) 的存储值对比 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000, dateStrings: true })
const q = async (sql: string) => (await conn.query(sql))[0] as any[]
console.log(`本地当前时间: ${new Date().toLocaleString('zh-CN')}`)
console.log(`MySQL NOW(): ${(await q(`SELECT NOW() AS n`))[0].n}（服务器会话时区）`)
console.log(`@@time_zone=${(await q(`SELECT @@session.time_zone AS z, @@global.time_zone AS g`))[0].z}/${(await q(`SELECT @@global.time_zone AS g`))[0].g}`)
const c = await q(`SELECT createdAt FROM cron_log ORDER BY createdAt DESC LIMIT 1`)
const a = await q(`SELECT createdAt FROM app_log ORDER BY createdAt DESC LIMIT 1`)
const j = await q(`SELECT lastRunAt FROM cron_job WHERE type='treeRefresh' AND enabled=1`)
console.log(`\n最新一行的时间戳原文：`)
console.log(`- cron_log（Sequelize 写入）: ${c[0].createdAt}`)
console.log(`- app_log（原生 mysql2 写入）: ${a[0].createdAt}`)
console.log(`- cron_job.lastRunAt（Sequelize 写入）: ${j[0].lastRunAt}`)
await conn.end()
process.exit(0)
