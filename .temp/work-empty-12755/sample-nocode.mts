/** 抽 3 条无码 BAIDU 活链无树 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT id, title, url FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND (extractCode IS NULL OR extractCode='') AND hasTree=0 LIMIT 3",
  { type: 'SELECT' },
)
for (const r of rows as any[]) console.log(`${r.id} ${r.url} :: ${r.title?.slice(0, 30)}`)
fs.writeFileSync('R:/frontAndBehind/.temp/work-empty-12755/nocode-sample-ids.json', JSON.stringify((rows as any[]).map((r) => r.id)))
await seq.close()
