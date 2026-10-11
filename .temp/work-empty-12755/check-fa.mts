/** 专项查 fa890f07(427 条任务)的完成日志 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT LEFT(message,200) AS msg, createdAt FROM app_log WHERE message LIKE '%fa890f07%' OR (category='ShareFileTree' AND message LIKE '%共 427%') ORDER BY id DESC LIMIT 5",
  { type: 'SELECT' },
)
for (const r of (rows as any[]).reverse()) console.log(`${new Date(r.createdAt).toISOString()} ${r.msg}`)
// 顺带:427 集合的最新建树计数(再采一次)
const ids = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-coded-no-tree-ids.json', 'utf-8'))
const r2: any[] = await seq.query(
  `SELECT SUM(hasTree=1) AS built FROM share WHERE id IN (:ids)`,
  { replacements: { ids }, type: 'SELECT' },
)
console.log('当前已建树:', (r2 as any[])[0].built, '/ 427')
await seq.close()
