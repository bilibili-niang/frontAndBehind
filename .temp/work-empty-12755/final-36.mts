/** 终态:剩余失败清单存档 + 全局 BAIDU 建树率 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const failIds = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-154-ids.json', 'utf-8'))
const rows: any[] = await seq.query('SELECT id FROM share WHERE id IN (:ids) AND hasTree = 0', { replacements: { ids: failIds }, type: 'SELECT' })
const final36 = (rows as any[]).map((r) => r.id)
fs.writeFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-final-36-ids.json', JSON.stringify(final36, null, 0))
console.log('剩余失败:', final36.length, '条 → baidu-failed-final-36-ids.json')
const [stat] = (await seq.query(
  "SELECT COUNT(*) AS total, SUM(hasTree=1) AS tree FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1",
)) as any[]
const s = (stat as any[])[0]
console.log(`全库 BAIDU 活链: ${s.tree}/${s.total} 有树(${(s.tree / s.total * 100).toFixed(1)}%)`)
await seq.close()
