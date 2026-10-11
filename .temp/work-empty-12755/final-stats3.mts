import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
// 窗口内 ShareFileTree 全部日志(无 message 过滤)
const rows: any[] = await seq.query(
  "SELECT category, LEFT(message,180) AS msg, createdAt FROM app_log WHERE category='ShareFileTree' AND createdAt BETWEEN '2026-10-11 08:20:00' AND '2026-10-11 09:15:00' ORDER BY id ASC LIMIT 10",
  { type: 'SELECT' },
)
console.log('窗口内 ShareFileTree 日志数(前10):', (rows as any[]).length)
for (const r of (rows as any[]).slice(0, 6)) console.log(`  ${new Date(r.createdAt).toISOString()} ${r.msg}`)
// 任务启动/完成行
const job: any[] = await seq.query(
  "SELECT category, LEFT(message,200) AS msg, createdAt FROM app_log WHERE createdAt BETWEEN '2026-10-11 08:00:00' AND '2026-10-11 09:30:00' AND (message LIKE '%启动%' OR message LIKE '%任务完成%') ORDER BY id ASC LIMIT 10",
  { type: 'SELECT' },
)
console.log('窗口内启动/完成行:')
for (const r of (job as any[])) console.log(`  ${new Date(r.createdAt).toISOString()} [${r.category}] ${r.msg}`)
await seq.close()
