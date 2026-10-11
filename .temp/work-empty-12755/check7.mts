/** 查 share 表 Border 资源(修正列名) */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const shares: any[] = await seq.query(
  "SELECT id, title, platform, status, linkStatus, hasTree, viewCount, totalSize, createdAt, tmdbMeta FROM share WHERE title LIKE :pat AND status = 0 LIMIT 10",
  { replacements: { pat: '%Border%' }, type: 'SELECT' },
)
console.log(JSON.stringify(shares, null, 1))
await seq.close()
