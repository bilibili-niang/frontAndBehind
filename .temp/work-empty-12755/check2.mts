/** 查 TMDB 12755 元数据 + 精确条目键 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')

const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/)
  if (m) env[m[1]] = m[2].trim()
}
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, {
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  dialect: 'mysql',
  logging: false,
})

const meta: any[] = await seq.query(
  'SELECT tmdbId, title, mediaType, year, posterPath FROM tmdb_meta_cache WHERE tmdbId = 12755',
  { type: 'SELECT' },
)
console.log('tmdb_meta_cache 12755:', JSON.stringify(meta))

const exact: any[] = await seq.query(
  "SELECT id, groupKey, title, status FROM share_item WHERE groupKey IN ('e:tmdb:12755', 'e:tmdb:12755:0')",
  { type: 'SELECT' },
)
console.log('精确键查询:', JSON.stringify(exact))

await seq.close()
