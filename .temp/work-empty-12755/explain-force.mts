/** 实验:FORCE/IGNORE INDEX 引导优化器走覆盖索引 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const WHERE = "sourceType IN ('crawl','import') AND status = 0 AND deletedAt IS NULL AND `share`.`hasTree` = 1"
const GOOD = 'idx_share_sourceType_status_hasTree_createdAt_id'

async function timeIt(label: string, sql: string) {
  const t0 = Date.now()
  await seq.query(sql)
  console.log(`${label}: ${Date.now() - t0}ms`)
}

console.log('=== 现状(优化器自选 status_createdAt) ===')
await timeIt('COUNT', `SELECT COUNT(*) FROM share WHERE ${WHERE}`)
await timeIt('分页', `SELECT id FROM share WHERE ${WHERE} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0`)

console.log('=== FORCE INDEX 覆盖索引 ===')
await timeIt('COUNT', `SELECT COUNT(*) FROM share FORCE INDEX(${GOOD}) WHERE ${WHERE}`)
await timeIt('分页', `SELECT id FROM share FORCE INDEX(${GOOD}) WHERE ${WHERE} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0`)
await timeIt('COUNT 复测', `SELECT COUNT(*) FROM share FORCE INDEX(${GOOD}) WHERE ${WHERE}`)

console.log('=== EXPLAIN FORCE 版 ===')
const [expl] = await seq.query(`EXPLAIN SELECT id FROM share FORCE INDEX(${GOOD}) WHERE ${WHERE} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0`)
for (const r of expl as any[]) console.log(`  access=${r.type} key=${r.key} rows=${r.rows} extra=${r.Extra}`)

// 管理列表对照(为什么它快):sourceType IN + deletedAt IS NULL,ORDER createdAt
console.log('=== EXPLAIN 管理列表(对照) ===')
const [expl2] = await seq.query("EXPLAIN SELECT id FROM share WHERE sourceType IN ('crawl','import') AND deletedAt IS NULL ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0")
for (const r of expl2 as any[]) console.log(`  access=${r.type} key=${r.key} rows=${r.rows} extra=${r.Extra}`)
await seq.close()
