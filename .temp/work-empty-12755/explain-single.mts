import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const GOOD = 'idx_share_sourceType_status_hasTree_createdAt_id'

// 单值等值:排序是否走索引序
const [e1] = await seq.query(`EXPLAIN SELECT id FROM share FORCE INDEX(${GOOD}) WHERE sourceType='crawl' AND status=0 AND deletedAt IS NULL AND hasTree=1 ORDER BY createdAt DESC, id ASC LIMIT 20`)
console.log('单值 crawl:', (e1 as any[]).map(r => `key=${r.key} rows=${r.rows} extra=${r.Extra}`).join(' | '))

// 各 sourceType 行数
const [dist] = await seq.query("SELECT sourceType, COUNT(*) AS n FROM share GROUP BY sourceType ORDER BY n DESC")
console.log('sourceType 分布:', (dist as any[]).map(r => `${r.sourceType}=${r.n}`).join(' '))

// ANALYZE 后优化器自选
await seq.query('ANALYZE TABLE share')
const WHERE = "sourceType IN ('crawl','import') AND status = 0 AND deletedAt IS NULL AND `share`.`hasTree` = 1"
const [e2] = await seq.query(`EXPLAIN SELECT id FROM share WHERE ${WHERE} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0`)
console.log('ANALYZE 后自选:', (e2 as any[]).map(r => `key=${r.key} rows=${r.rows} extra=${r.Extra}`).join(' | '))
const t0 = Date.now()
await seq.query(`SELECT COUNT(*) FROM share WHERE ${WHERE}`)
console.log(`ANALYZE 后 COUNT 实测: ${Date.now() - t0}ms`)
await seq.close()
