/** 导出 427 条 id 存档 + 重置哨兵(fileTree 置 NULL)使其重回 noTree 队列 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const ids: any[] = await seq.query(
  "SELECT id FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND extractCode IS NOT NULL AND extractCode != '' AND hasTree=0",
  { type: 'SELECT' },
)
const idList = (ids as any[]).map((r) => r.id)
fs.writeFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-coded-no-tree-ids.json', JSON.stringify(idList, null, 0))
console.log(`存档 ${idList.length} 条 id → baidu-coded-no-tree-ids.json`)

const [res] = (await seq.query(
  "UPDATE share SET fileTree = NULL WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND extractCode IS NOT NULL AND extractCode != '' AND hasTree=0 AND fileTree IS NOT NULL",
)) as any[]
console.log('哨兵重置(置 NULL)行数:', res.affectedRows)
await seq.close()
