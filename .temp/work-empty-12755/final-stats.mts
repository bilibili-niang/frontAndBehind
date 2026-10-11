/** 本轮(今天 UTC 10:00-10:40)百度探测 reason 分布 + 154 失败条留存确认 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  `SELECT
     SUM(message LIKE '%递归建树成功%') AS treeOk,
     SUM(message LIKE '%缺 shareid%') AS noShareid,
     SUM(message LIKE '%失效%') AS invalid,
     SUM(message LIKE '%-21%') AS punished21,
     SUM(message LIKE '%提取码%') AS passcode,
     COUNT(*) AS total
   FROM app_log
   WHERE category='ShareFileTree' AND message LIKE '%BAIDU%' AND message LIKE '%/1000%'
     AND createdAt BETWEEN '2026-10-11 09:00:00' AND '2026-10-11 11:00:00'`,
  { type: 'SELECT' },
)
console.log('本轮 reason 分布:', JSON.stringify((rows as any[])[0]))
// 154 失败条的哨兵确认(它们是否都留了 30 天哨兵)
const ids = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-coded-no-tree-ids.json', 'utf-8'))
const fails: any[] = await seq.query(
  "SELECT id FROM share WHERE id IN (:ids) AND hasTree=0",
  { replacements: { ids }, type: 'SELECT' },
)
const failIds = (fails as any[]).map((r) => r.id)
fs.writeFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-154-ids.json', JSON.stringify(failIds, null, 0))
console.log(`失败条留存: ${failIds.length} 条(id 已存 baidu-failed-154-ids.json,供择期重置重跑)`)
await seq.close()
