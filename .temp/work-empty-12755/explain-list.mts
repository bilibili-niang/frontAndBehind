/** EXPLAIN + 分段计时 /share/list 的三条子查询 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })

const WHERE = "sourceType IN ('crawl','import') AND status = 0 AND deletedAt IS NULL AND `share`.`hasTree` = 1"

// 索引现状
const idx: any[] = await seq.query('SHOW INDEX FROM share', { type: 'SELECT' })
const byName = new Map<string, string[]>()
for (const r of idx as any[]) {
  const arr = byName.get(r.Key_name) ?? []
  arr.push(`${r.Column_name}${r.Sub_part ? `(${r.Sub_part})` : ''}`)
  byName.set(r.Key_name, arr)
}
console.log('=== share 表索引 ===')
for (const [name, cols] of byName) console.log(`  ${name}: ${cols.join(',')}`)

// 分段计时
async function timeIt(label: string, sql: string) {
  const t0 = Date.now()
  await seq.query(sql)
  console.log(`${label}: ${Date.now() - t0}ms`)
}
console.log('=== 分段计时(跨网本地) ===')
await timeIt('COUNT', `SELECT COUNT(*) FROM share WHERE ${WHERE}`)
await timeIt('分页id查询', `SELECT id FROM share WHERE ${WHERE} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0`)
await timeIt('COUNT 二次(热缓冲)', `SELECT COUNT(*) FROM share WHERE ${WHERE}`)

console.log('=== EXPLAIN 分页查询 ===')
const [expl] = await seq.query(`EXPLAIN SELECT id FROM share WHERE ${WHERE} ORDER BY createdAt DESC, id ASC LIMIT 20 OFFSET 0`)
for (const r of expl as any[]) console.log(`  type=${r.select_type} ${r.table} access=${r.type} key=${r.key} rows=${r.rows} filtered=${r.filtered} extra=${r.Extra}`)

console.log('=== EXPLAIN COUNT ===')
const [expl2] = await seq.query(`EXPLAIN SELECT COUNT(*) FROM share WHERE ${WHERE}`)
for (const r of expl2 as any[]) console.log(`  ${r.table} access=${r.type} key=${r.key} rows=${r.rows} extra=${r.Extra}`)

// 行数基线
const [cnt] = (await seq.query('SELECT COUNT(*) AS n FROM share')) as any[]
console.log(`share 总行数: ${(cnt as any)[0].n}`)
await seq.close()
