/** 查 BAIDU 有码无树 428 条的 fileTree 哨兵分布 + 今天的树任务日志 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const dist: any[] = await seq.query(
  `SELECT
     SUM(CASE WHEN fileTree IS NULL THEN 1 ELSE 0 END) AS neverProbed,
     SUM(CASE WHEN fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.noTreeProbedAt') IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt')) >= DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 30 DAY),'%Y-%m-%dT%H:%i:%sZ') THEN 1 ELSE 0 END) AS sentinelFresh,
     SUM(CASE WHEN fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.noTreeProbedAt') IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt')) < DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 30 DAY),'%Y-%m-%dT%H:%i:%sZ') THEN 1 ELSE 0 END) AS sentinelStale,
     COUNT(*) AS total
   FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND extractCode IS NOT NULL AND extractCode != '' AND hasTree=0`,
  { type: 'SELECT' },
)
console.log('428 条哨兵分布:', JSON.stringify((dist as any[])[0]))

// 有哨兵的按日期分组看(是不是今天一波打的)
const byDate: any[] = await seq.query(
  `SELECT JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt')) AS probedAt, COUNT(*) AS n
   FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND extractCode != '' AND hasTree=0 AND fileTree IS NOT NULL
   GROUP BY probedAt ORDER BY probedAt DESC LIMIT 8`,
  { type: 'SELECT' },
)
console.log('哨兵时间分布:')
for (const r of byDate as any[]) console.log(`  ${r.probedAt}: ${r.n} 条`)
await seq.close()
