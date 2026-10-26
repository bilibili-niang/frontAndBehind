/** 排查调度器 undefined 错误是否在修复部署后复发：时间分布 + 触发来源 */
import 'dotenv/config'
import { createRequire } from 'node:module'
const require2 = createRequire('P:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require2('mysql2/promise')

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT) || 3306,
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
  const deployAt = '2026-10-22 09:17:00' // c38bdd7f（调度器修复）部署完成时刻（UTC）

  const [rows] = await conn.query(
    `SELECT createdAt FROM app_log WHERE createdAt >= ? AND level='error' AND message LIKE '[Scheduler] 未知的任务类型%' ORDER BY id DESC LIMIT 60`, [since])
  const list = (rows as any[]).map(r => (r as any).createdAt)
  const after = list.filter(t => String(t).slice(0, 19) >= deployAt.replace('T', ' '))
  console.log(`24h 错误总数: ${list.length}，其中修复部署（${deployAt}）之后: ${after.length}`)
  if (after.length) {
    console.log('部署后样本:', after.slice(0, 8))
  } else if (list.length) {
    console.log('最新一条（部署前）:', list[0])
  }
  await conn.end()
}
main().catch(e => {
  console.error('异常：', String(e).slice(0, 300))
  process.exit(1)
})
