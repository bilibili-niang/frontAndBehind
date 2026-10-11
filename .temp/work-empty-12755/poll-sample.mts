import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const ids = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-154-ids.json', 'utf-8')).slice(0, 3)
const rows: any[] = await seq.query(
  "SELECT id, hasTree, LEFT(fileTree, 120) AS head FROM share WHERE id IN (:ids)",
  { replacements: { ids }, type: 'SELECT' },
)
for (const r of rows as any[]) console.log(`${r.id.slice(0,8)} hasTree=${r.hasTree} head=${r.head?.slice(0, 100)}`)
await seq.close()
