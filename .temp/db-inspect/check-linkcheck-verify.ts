/**
 * 链接检测验证辅助脚本（配合 ShareLinkCheckService 诊断日志）
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下运行）：
 *   npx tsx ../../../.temp/check-linkcheck-verify.ts stats        share 表 linkStatus 分布基线
 *   npx tsx ../../../.temp/check-linkcheck-verify.ts logs [N]     app_log 最近 N 条检测日志（默认 60）
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
const mysql = backendRequire('mysql2/promise')

dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const mode = process.argv[2] || 'stats'

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })

  if (mode === 'stats') {
    const [rows] = await conn.query(
      `SELECT platform, linkStatus, COUNT(*) AS cnt, MAX(linkCheckedAt) AS lastChecked
       FROM share WHERE deletedAt IS NULL GROUP BY platform, linkStatus ORDER BY platform, linkStatus`
    )
    console.log('=== share 表 platform × linkStatus 分布 ===')
    console.table(rows)
  } else if (mode === 'logs') {
    const n = Number(process.argv[3]) || 60
    const [rows] = await conn.query(
      `SELECT createdAt, message FROM app_log
       WHERE category = 'ShareLinkCheckService'
       ORDER BY createdAt DESC LIMIT ?`, [n]
    )
    console.log(`=== app_log 最近 ${rows.length} 条检测日志（时间正序）===`)
    for (const r of (rows as any[]).reverse()) console.log(`[${r.createdAt}] ${r.message}`)
  } else if (mode === 'dbstats') {
    const [total] = await conn.query(`SELECT COUNT(*) AS n, MAX(createdAt) AS latest FROM app_log`)
    console.log('app_log 总量:', total)
    const [recent] = await conn.query(
      `SELECT category, level, COUNT(*) AS cnt FROM app_log
       WHERE createdAt > NOW() - INTERVAL 2 HOUR GROUP BY category, level ORDER BY cnt DESC LIMIT 15`
    )
    console.log('=== 近 2 小时 app_log 分布 ===')
    console.table(recent)
  } else {
    console.log(`未知模式: ${mode}（可选 stats / logs）`)
  }

  await conn.end()
}

main().catch(e => { console.error(e); process.exit(1) })
