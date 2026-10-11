/** 查最近树刷新任务对 BAIDU 的失败 reason 分布 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT LEFT(message, 220) AS msg, createdAt FROM app_log WHERE category='ShareFileTree' AND message LIKE '%BAIDU%' AND createdAt >= '2026-10-10' ORDER BY id DESC LIMIT 30",
  { type: 'SELECT' },
)
for (const r of (rows as any[]).reverse()) console.log(`${new Date(r.createdAt).toISOString()} ${r.msg}`)
await seq.close()
