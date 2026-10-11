import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const failIds = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-failed-154-ids.json', 'utf-8'))
const rows: any[] = await seq.query(
  "SELECT SUM(hasTree=1) AS built, SUM(hasTree=0) AS left0, COUNT(*) AS total FROM share WHERE id IN (:ids)",
  { replacements: { ids: failIds }, type: 'SELECT' },
)
const r = (rows as any[])[0]
console.log(`第二轮:原失败 154 条中已建树 ${r.built} / 仍未建 ${r.left0}`)
await seq.close()
