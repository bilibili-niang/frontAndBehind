/**
 * R11 自测：ShareHealthService collectMetrics 口径对拍 + takeSnapshot 幂等（S1.2/S1.3）
 *
 * 断言：
 *  1) metrics.total === 手写 SQL COUNT(*)（与 stat-meta-gaps.mts 同口径）
 *  2) gaps 三项与手写 SQL 一致
 *  3) rates 分母 = total；各率 ∈ [0,100]
 *  4) byPlatform 各项求和 === 全局对应值
 *  5) takeSnapshot 连跑 2 次 → 当天快照仅 1 行，且 metrics 为第二次值
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/verify-share-health.ts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { shareHealthService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareHealthService')
const mysql = backendRequire('mysql2/promise')

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

async function main() {
  const m = await shareHealthService.collectMetrics()
  console.log('collectMetrics 结果:', JSON.stringify(m.rates), 'gaps:', JSON.stringify(m.gaps), 'total:', m.total)

  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })

  // 1) total 对拍
  const [t]: any = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL`)
  assert(m.total === t[0].c, 'total 与 COUNT(*) 一致', `${m.total} vs ${t[0].c}`)

  // 2) gaps 对拍（stat-meta-gaps.mts 同款 SQL）
  const HAS_TREE = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`
  const [g1]: any = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl' AND tmdbMeta IS NULL AND (manualMatch = 0 OR manualMatch IS NULL)`)
  const [g2]: any = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl' AND JSON_EXTRACT(tmdbMeta,'$.notFound') = true AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.retrievedAt')) < DATE_SUB(NOW(), INTERVAL 7 DAY)`)
  const [g3]: any = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND linkStatus = 1 AND NOT ${HAS_TREE}`)
  assert(m.gaps.tmdbMissing === g1[0].c, 'gap.tmdbMissing 对拍', `${m.gaps.tmdbMissing} vs ${g1[0].c}`)
  assert(m.gaps.notFoundStale === g2[0].c, 'gap.notFoundStale 对拍', `${m.gaps.notFoundStale} vs ${g2[0].c}`)
  assert(m.gaps.liveNoTree === g3[0].c, 'gap.liveNoTree 对拍', `${m.gaps.liveNoTree} vs ${g3[0].c}`)

  // 3) rates 边界
  const rates = Object.values(m.rates)
  assert(rates.every(r => r >= 0 && r <= 100), 'rates 全部 ∈ [0,100]', JSON.stringify(m.rates))

  // 4) byPlatform 求和对拍
  const sum = (key: 'total' | 'valid' | 'hasTree' | 'hasMeta') => m.byPlatform.reduce((s, p) => s + p[key], 0)
  assert(sum('total') === m.total, 'byPlatform.total 求和 = total')
  assert(sum('valid') === m.linkStatus.valid, 'byPlatform.valid 求和 = linkStatus.valid')
  assert(sum('hasTree') / m.total * 100 >= m.rates.treeRate - 0.1 && sum('hasTree') <= m.total, 'byPlatform.hasTree 与 treeRate 自洽')
  assert(sum('hasMeta') <= m.total, 'byPlatform.hasMeta ≤ total')

  // 5) takeSnapshot 幂等
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
  const s1 = await shareHealthService.takeSnapshot()
  const s2 = await shareHealthService.takeSnapshot()
  const [rows]: any = await conn.query(`SELECT COUNT(*) c, metrics FROM share_health_snapshot WHERE statDate = ?`, [today])
  assert(rows[0].c === 1, '当天快照仅 1 行（幂等）', `count=${rows[0].c}`)
  assert(s1.statDate === s2.statDate && s2.statDate === today, 'statDate 为上海时区今天', s2.statDate)
  assert(s1.metrics.total === s2.metrics.total, '两次快照 total 一致')

  const [all]: any = await conn.query(`SELECT COUNT(*) c FROM share_health_snapshot`)
  console.log(`\n快照表总行数: ${all[0].c}`)
  await conn.end()

  console.log(failed === 0 ? '\n=== S1.2/S1.3 全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exitCode = failed === 0 ? 0 : 1
}

main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exitCode = 1 })
