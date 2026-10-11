import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
// 1. app_log 全列查 jobId
const rows: any[] = await seq.query("SELECT category, LEFT(message,220) AS msg, createdAt FROM app_log WHERE message LIKE '%fa890f07%' ORDER BY id DESC LIMIT 5", { type: 'SELECT' })
console.log('app_log:', (rows as any[]).length ? '' : '(无)')
for (const r of (rows as any[]).reverse()) console.log(`  ${new Date(r.createdAt).toISOString()} [${r.category}] ${r.msg}`)
// 2. cron_log 表有没有
try {
  const cl: any[] = await seq.query("SELECT id, LEFT(COALESCE(summary,message,result),180) AS head, createdAt FROM cron_log WHERE jobId LIKE '%fa890f07%' OR summary LIKE '%fa890f07%' ORDER BY id DESC LIMIT 3", { type: 'SELECT' })
  console.log('cron_log:', (cl as any[]).length ? '' : '(无)')
  for (const r of (cl as any[]).reverse()) console.log(`  ${new Date(r.createdAt).toISOString()} ${r.head}`)
} catch (e) { console.log('cron_log 查询失败:', (e as Error).message.slice(0, 100)) }
await seq.close()
