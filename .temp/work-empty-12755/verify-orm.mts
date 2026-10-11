/** 用真实 Sequelize 模型(config/db 注册)验证 listParallel 新形态:hint 表名=别名 Share */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) process.env[m[1]] = m[2].trim() }
const { Op, literal } = require('sequelize')
const seq = require('R:/frontAndBehind/backend/apps/crossPlatformBackend/src/config/db').default
seq.options.logging = (sql: string) => { if (sql.includes('INDEX')) console.log('SQL>', sql.slice(0, 200)) }
const Share = require('R:/frontAndBehind/backend/apps/crossPlatformBackend/src/schema/share/Share').default

const IDX = 'idx_share_sourceType_status_hasTree_createdAt_id'
const alias = Share.name
console.log('模型别名:', alias)
const hint = `/*+ INDEX(\`${alias}\` \`${IDX}\`) */ `
const where = { sourceType: { [Op.in]: ['crawl', 'import'] }, status: 0, deletedAt: null }
try {
  const t0 = Date.now()
  const row = await Share.findOne({ where, attributes: [[literal(`${hint}COUNT(*)`), 'n']], raw: true })
  console.log('count findOne:', JSON.stringify(row), `${Date.now() - t0}ms`)
  const t1 = Date.now()
  const rows = await Share.findAll({ where, attributes: [[literal(`${hint}\`${alias}\`.\`id\``), 'id']], order: [['createdAt', 'DESC'], ['id', 'ASC']], limit: 20, offset: 0 })
  console.log('分页行数:', rows.length, `${Date.now() - t1}ms`)
  // EXPLAIN 确认 hint 生效(Sequelize 生成形态:FROM `share` AS `Share`)
  const sql = `SELECT /*+ INDEX(\`${alias}\` \`${IDX}\`) */ \`${alias}\`.\`id\` FROM \`share\` AS \`${alias}\` WHERE \`${alias}\`.\`deletedAt\` IS NULL AND \`${alias}\`.\`sourceType\` IN ('crawl','import') AND \`${alias}\`.\`status\` = 0 ORDER BY \`${alias}\`.\`createdAt\` DESC, \`${alias}\`.\`id\` ASC LIMIT 20`
  const [e] = await seq.query('EXPLAIN ' + sql)
  console.log('EXPLAIN:', (e as any[]).map((r: any) => `key=${r.key} rows=${r.rows} extra=${r.Extra}`).join(' | '))
} catch (err) {
  console.error('失败:', (err as Error).message.slice(0, 300))
}
await seq.close()
process.exit(0)
