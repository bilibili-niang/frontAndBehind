/** 排查 Scheduler「未知的任务类型: undefined」来源：错误时间分布 + cron_job 异常行 */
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
  const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')

  const [errs] = await conn.query(
    `SELECT createdAt FROM app_log WHERE createdAt >= ? AND level='error' AND message LIKE '[Scheduler] 未知的任务类型%' ORDER BY id DESC LIMIT 30`, [since])
  console.log('=== 错误时间分布（最近30条）===')
  for (const r of errs as any[]) console.log(' ', (r as any).createdAt)

  const [badRows] = await conn.query(
    `SELECT id, name, type, enabled FROM cron_job WHERE type IS NULL OR type = '' OR name IS NULL`)
  console.log('=== cron_job type/name 异常行 ===')
  console.log(JSON.stringify(badRows))
  if (!(badRows as any[]).length) console.log('（无）')

  const [all] = await conn.query(`SELECT id, name, type, enabled FROM cron_job`)
  console.log('=== cron_job 全行类型清单 ===')
  const seen: Record<string, any[]> = {}
  for (const j of all as any[]) {
    const key = `${j.type}`
    ;(seen[key] ||= []).push({ name: j.name?.slice(0, 24), enabled: j.enabled })
  }
  for (const [t, rows] of Object.entries(seen)) {
    console.log(`type=${t} x${rows.length}`, rows.slice(0, 3))
  }

  await conn.end()
}
main().catch(e => {
  console.error('异常：', String(e).slice(0, 300))
  process.exit(1)
})
