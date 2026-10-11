import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const failIds = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-154-ids.json', 'utf-8'))
const w: any[] = await seq.query(
  "SELECT MIN(JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt'))) AS mn, MAX(JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt'))) AS mx FROM share WHERE id IN (:ids)",
  { replacements: { ids: failIds }, type: 'SELECT' },
)
const { mn, mx } = (w as any[])[0]
console.log(`本轮失败哨兵窗口: ${mn} ~ ${mx}`)
const logs: any[] = await seq.query(
  `SELECT
     SUM(message LIKE '%递归建树成功%') AS treeOk,
     SUM(message LIKE '%缺 shareid%') AS noShareid,
     SUM(message LIKE '%失效%') AS invalid,
     SUM(message LIKE '%-21%') AS punished21,
     COUNT(*) AS total
   FROM app_log
   WHERE category='ShareFileTree' AND message LIKE '%BAIDU%' AND message LIKE '%/427%'
     AND createdAt BETWEEN :mn AND :mx`,
  { replacements: { mn: mn.replace('T', ' ').slice(0, 19), mx: mx.replace('T', ' ').slice(0, 19) }, type: 'SELECT' },
)
console.log('窗口内 reason 分布:', JSON.stringify((logs as any[])[0]))
await seq.close()
