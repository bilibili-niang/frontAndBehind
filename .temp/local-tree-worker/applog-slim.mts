/**
 * app_log 瘦身（2026-09-29 用户关注表过大）：
 * 1. 删 7 天前的应用日志（排查窗口 7 天足够）
 * 2. OPTIMIZE TABLE 物理回收空间
 * 3. 收紧生产 dataClean 行阈值：appLogMaxSizeMB 100→40 / appLogTargetSizeMB 50→15
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

const before = await q(`SELECT COUNT(*) AS n FROM app_log`)
const del = await q(`DELETE FROM app_log WHERE createdAt < DATE_SUB(NOW(), INTERVAL 7 DAY)`)
console.log(`[${ts()}] 已删 7 天前日志：${del.affectedRows} 条（删前 ${(before as any[])[0].n}）`)

console.log(`[${ts()}] OPTIMIZE TABLE app_log 执行中（锁表几秒，物理回收空间）…`)
await conn.query(`OPTIMIZE TABLE app_log`)

const after = await q(`SELECT COUNT(*) AS n FROM app_log`)
const size = await q(`SELECT ROUND((DATA_LENGTH+INDEX_LENGTH)/1024/1024,1) AS mb FROM information_schema.tables t WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_NAME = 'app_log'`)
console.log(`[${ts()}] app_log 瘦身后：${after[0].n} 行 / ${size[0].mb}MB`)

await conn.query(
  `UPDATE cron_job SET config = JSON_SET(COALESCE(config, '{}'), '$.appLogMaxSizeMB', 40, '$.appLogTargetSizeMB', 15)
   WHERE type = 'dataClean' AND enabled = 1`
)
const [cfg] = await q(`SELECT config FROM cron_job WHERE type = 'dataClean' AND enabled = 1`)
console.log(`[${ts()}] dataClean 阈值已收紧：${JSON.stringify(cfg[0].config)}（超 40MB 自动分批删回 15MB）`)
await conn.end()
process.exit(0)
