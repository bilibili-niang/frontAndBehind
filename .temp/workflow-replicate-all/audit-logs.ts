/** 只读日志审计 v2：app_log error 样本 + cron_log failed/skip + workflow 步骤 error */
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

  const [appCnt] = await conn.query(
    `SELECT level, COUNT(*) AS cnt FROM app_log WHERE createdAt >= ? AND level = 'error' GROUP BY level`, [since])
  console.log('=== app_log 近6h error 计数 ===')
  console.log(JSON.stringify(appCnt))

  const [appSamples] = await conn.query(
    `SELECT message FROM app_log WHERE createdAt >= ? AND level = 'error' ORDER BY id DESC LIMIT 12`, [since])
  console.log('=== app_log error 样本 ===')
  for (const r of appSamples as any[]) console.log(` ${String(r.message).slice(0, 150)}`)
  if (!(appSamples as any[]).length) console.log('（无）')

  const [cronCnt] = await conn.query(
    `SELECT status, COUNT(*) AS cnt FROM cron_log WHERE createdAt >= ? AND status IN ('failed','skip') GROUP BY status`, [since])
  console.log('=== cron_log 近6h failed/skip 计数 ===')
  console.log(JSON.stringify(cronCnt))

  const [cronSamples] = await conn.query(
    `SELECT status, jobType, message FROM cron_log WHERE createdAt >= ? AND status IN ('failed','skip') ORDER BY id DESC LIMIT 12`, [since])
  console.log('=== cron_log failed/skip 样本 ===')
  for (const r of cronSamples as any[]) console.log(` [${r.status}] ${r.jobType}: ${String(r.message).slice(0, 150)}`)
  if (!(cronSamples as any[]).length) console.log('（无）')

  const [stepErr] = await conn.query(
    `SELECT runId, nodeType, error FROM workflow_run_step WHERE createdAt >= ? AND error IS NOT NULL AND error != '' ORDER BY id DESC LIMIT 12`, [since])
  console.log('=== workflow 步骤 error（近6h）===')
  for (const r of stepErr as any[]) console.log(` run${r.runId} ${r.nodeType}: ${String(r.error).slice(0, 120)}`)
  if (!(stepErr as any[]).length) console.log('（无）')

  await conn.end()
}
main().catch(e => {
  console.error('审计脚本异常：', String(e).slice(0, 300))
  process.exit(1)
})
