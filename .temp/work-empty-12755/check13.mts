/** 查 15:00 后的操作日志时间线:改绑动作 + 失效 + 重算 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT level, category, LEFT(message,160) AS msg, createdAt FROM app_log WHERE createdAt >= '2026-10-11 14:50:00' ORDER BY createdAt ASC LIMIT 60",
  { type: 'SELECT' },
)
for (const r of rows) console.log(`[${r.level}] ${new Date(r.createdAt).toISOString()} ${r.category || ''} ${r.msg}`)
await seq.close()
