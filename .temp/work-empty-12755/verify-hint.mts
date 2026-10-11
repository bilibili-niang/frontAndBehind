/** 验证 hint SQL 形态(与 Sequelize literal 生成一致)的语法+EXPLAIN+耗时 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const IDX = 'idx_share_sourceType_status_hasTree_createdAt_id'
const HINT = `\`share\` \`${IDX}\``

// 模拟 Sequelize 生成形态(FROM `share` AS `share`)
const countSql = `SELECT /*+ INDEX(${HINT}) */ COUNT(*) AS \`n\` FROM \`share\` AS \`share\` WHERE \`share\`.\`sourceType\` IN ('crawl','import') AND \`share\`.\`status\` = 0 AND \`share\`.\`deletedAt\` IS NULL AND \`share\`.\`hasTree\` = 1`
const pageSql = `SELECT /*+ INDEX(${HINT}) */ \`share\`.\`id\` FROM \`share\` AS \`share\` WHERE \`share\`.\`sourceType\` IN ('crawl','import') AND \`share\`.\`status\` = 0 AND \`share\`.\`deletedAt\` IS NULL AND \`share\`.\`hasTree\` = 1 ORDER BY \`share\`.\`createdAt\` DESC, \`share\`.\`id\` ASC LIMIT 20 OFFSET 0`

async function timeIt(label: string, sql: string) {
  const t0 = Date.now()
  const [rows] = await seq.query(sql)
  console.log(`${label}: ${Date.now() - t0}ms`)
  return rows
}

console.log('=== EXPLAIN(hint 生效验证) ===')
const [e1] = await seq.query("EXPLAIN " + countSql)
for (const r of e1 as any[]) console.log(`  COUNT: key=${r.key} rows=${r.rows} extra=${r.Extra}`)
const [e2] = await seq.query("EXPLAIN " + pageSql)
for (const r of e2 as any[]) console.log(`  分页: key=${r.key} rows=${r.rows} extra=${r.Extra}`)

console.log('=== 实测(hint 版) ===')
const rows = await timeIt('COUNT', countSql)
console.log('  total =', (rows as any[])[0].n)
await timeIt('分页', pageSql)
await timeIt('COUNT 复测', countSql)
await seq.close()
