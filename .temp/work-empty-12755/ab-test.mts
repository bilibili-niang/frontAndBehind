/** A/B 交替采样:无 hint vs 有 hint,各 4 轮取中位(同窗口共享库负载噪声) */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const HINT = '`share` `idx_share_sourceType_status_hasTree_createdAt_id`'
const WHERE = "`share`.`sourceType` IN ('crawl','import') AND `share`.`status` = 0 AND `share`.`deletedAt` IS NULL AND `share`.`hasTree` = 1"
const countA = `SELECT COUNT(*) AS \`n\` FROM \`share\` AS \`share\` WHERE ${WHERE}`
const countB = `SELECT /*+ INDEX(${HINT}) */ COUNT(*) AS \`n\` FROM \`share\` AS \`share\` WHERE ${WHERE}`
const pageA = `SELECT \`share\`.\`id\` FROM \`share\` AS \`share\` WHERE ${WHERE} ORDER BY \`share\`.\`createdAt\` DESC, \`share\`.\`id\` ASC LIMIT 20 OFFSET 0`
const pageB = `SELECT /*+ INDEX(${HINT}) */ \`share\`.\`id\` FROM \`share\` AS \`share\` WHERE ${WHERE} ORDER BY \`share\`.\`createdAt\` DESC, \`share\`.\`id\` ASC LIMIT 20 OFFSET 0`

const time = async (sql: string) => { const t0 = Date.now(); await seq.query(sql); return Date.now() - t0 }
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]

const aC: number[] = [], bC: number[] = [], aP: number[] = [], bP: number[] = []
// 预热各一次
await time(countA); await time(countB); await time(pageA); await time(pageB)
for (let i = 0; i < 4; i++) {
  aC.push(await time(countA)); bC.push(await time(countB))
  aP.push(await time(pageA)); bP.push(await time(pageB))
}
console.log(`COUNT  无hint 中位 ${med(aC)}ms [${aC}]  |  hint 中位 ${med(bC)}ms [${bC}]`)
console.log(`分页   无hint 中位 ${med(aP)}ms [${aP}]  |  hint 中位 ${med(bP)}ms [${bP}]`)
await seq.close()
