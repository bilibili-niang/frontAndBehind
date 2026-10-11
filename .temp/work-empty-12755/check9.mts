/** 查 listItems 聚合缓存的运转日志:冷构建/刷新/失败 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const rows: any[] = await seq.query(
  "SELECT id, level, category, LEFT(message, 200) AS msg, createdAt FROM app_log WHERE message LIKE '%影片聚合%' ORDER BY id DESC LIMIT 25",
  { type: 'SELECT' },
)
for (const r of rows) console.log(`#${r.id} [${r.level}] ${new Date(r.createdAt).toISOString()} ${r.msg}`)
await seq.close()
