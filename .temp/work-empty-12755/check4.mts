/** 查 app_log 中 e:tmdb:12755 的历史痕迹 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const cols: any[] = await seq.query('SHOW COLUMNS FROM app_log', { type: 'SELECT' })
console.log('app_log 列:', cols.map((c: any) => c.Field).join(','))

// 精确查 e:tmdb:12755(注意别匹配到 1275536:用 ' 12755' 或带引号/边界的形式多试)
const logs: any[] = await seq.query(
  "SELECT id, createdAt, LEFT(message, 300) AS msg FROM app_log WHERE message LIKE '%e:tmdb:12755%' AND message NOT LIKE '%e:tmdb:1275536%' ORDER BY id DESC LIMIT 15",
  { type: 'SELECT' },
)
console.log('e:tmdb:12755 相关日志:', JSON.stringify(logs, null, 1))

await seq.close()
