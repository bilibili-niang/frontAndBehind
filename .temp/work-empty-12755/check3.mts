/** 查 tmdb_meta_cache 结构/12755 + share 旧 tmdbId 直挂 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const tables: any[] = await seq.query("SHOW TABLES LIKE '%tmdb%'", { type: 'SELECT' })
console.log('tmdb 相关表:', JSON.stringify(tables))

const cols: any[] = await seq.query('SHOW COLUMNS FROM tmdb_meta_cache', { type: 'SELECT' })
console.log('tmdb_meta_cache 列:', cols.map((c: any) => c.Field).join(','))

const items: any[] = await seq.query("SELECT id, groupKey, title, status, matchStatus FROM share_item WHERE externalId = '12755'", { type: 'SELECT' })
console.log('share_item externalId=12755:', JSON.stringify(items))

const shares: any[] = await seq.query(
  "SELECT id, title, platform, status, linkStatus, JSON_EXTRACT(tmdbMeta, '$.tmdbId') AS tmdbId FROM share WHERE JSON_EXTRACT(tmdbMeta, '$.tmdbId') = 12755 LIMIT 10",
  { type: 'SELECT' },
)
console.log('share tmdbMeta.tmdbId=12755:', JSON.stringify(shares))

await seq.close()
