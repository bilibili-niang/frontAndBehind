/**
 * 步骤④修复验证：ShareRepository.collectHealthStats（新 ORM 口径）vs 原 5 条原生 SQL（旧口径）数值对比
 *
 * 两边都直连 .env 的数据库（远程线上库，只读查询），逐项打印对比：
 *   byPlatform / linkStatus / sourceType / extractCount / tmdbMissing / notFoundStale / liveNoTree
 * 预期：全部一致（notFoundStale 可能因时钟源 DB NOW()→应用 Date.now() 有秒级窗口差，容忍 ±1）
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/sequelize-json-path-demo/verify-health-stats.mts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
require('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })

const mod = await import(
  pathToFileUrl('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.ts')
)
const ShareRepository = (mod as any).default
// app 的 db 实例：注册装饰器模型（不 import 会 ModelNotInitialized），旧 SQL 复用同一实例
const seq = (await import(
  pathToFileUrl('../../backend/apps/crossPlatformBackend/src/config/db.ts')
)).default


function pathToFileUrl(rel: string): URL {
  const { pathToFileURL: p } = require('node:url')
  const { resolve } = require('node:path')
  return p(resolve(import.meta.dirname ?? '.', rel))
}

const repo = new (ShareRepository as any)()

// 旧口径 5 条原生 SQL（迁移前实现，git 12f9dd2e 之前）
const HAS_TREE_SQL = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL)`

const oldByPlatform = await seq.query(`
  SELECT platform, COUNT(*) AS total, SUM(linkStatus = 1) AS valid,
         SUM(${HAS_TREE_SQL}) AS hasTree, SUM(tmdbMeta IS NOT NULL) AS hasMeta
    FROM share WHERE deletedAt IS NULL GROUP BY platform ORDER BY total DESC`)
const oldStatus = await seq.query(`SELECT linkStatus, COUNT(*) AS c FROM share WHERE deletedAt IS NULL GROUP BY linkStatus`)
const oldSource = await seq.query(`SELECT sourceType, COUNT(*) AS c FROM share WHERE deletedAt IS NULL GROUP BY sourceType`)
const oldExtract = await seq.query(`SELECT COUNT(*) AS c FROM share WHERE deletedAt IS NULL AND extractCode IS NOT NULL AND extractCode != ''`)
const oldGaps = await seq.query(`
  SELECT
    (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND sourceType = 'crawl'
       AND tmdbMeta IS NULL AND (manualMatch = 0 OR manualMatch IS NULL)) AS tmdbMissing,
    (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND sourceType = 'crawl'
       AND JSON_EXTRACT(tmdbMeta, '$.notFound') = true
       AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.retrievedAt')) < DATE_SUB(NOW(), INTERVAL 7 DAY)) AS notFoundStale,
    (SELECT COUNT(*) FROM share WHERE deletedAt IS NULL AND linkStatus = 1 AND NOT ${HAS_TREE_SQL}) AS liveNoTree`)

const rows = (r: unknown) => (Array.isArray(r) ? (r[0] as any[]) : (r as any[]))
const newStats = await repo.collectHealthStats()

let fail = 0
const eq = (label: string, a: unknown, b: unknown, tol = 0) => {
  const na = Number(a), nb = Number(b)
  const ok = Math.abs(na - nb) <= tol
  if (!ok) fail++
  console.log(`${ok ? '✅' : '❌'} ${label}: new=${na} old=${nb}`)
}

console.log('== byPlatform ==')
const oldRows = rows(oldByPlatform)
const newRows = newStats.byPlatformRows
if (oldRows.length !== newRows.length) { console.log(`❌ 平台数不一致 old=${oldRows.length} new=${newRows.length}`); fail++ }
for (const o of oldRows) {
  const n = newRows.find(r => r.platform === String(o.platform))
  if (!n) { console.log(`❌ 平台 ${o.platform} 新版缺失`); fail++; continue }
  eq(`platform ${o.platform}.total`, n.total, o.total)
  eq(`platform ${o.platform}.valid`, n.valid, o.valid)
  eq(`platform ${o.platform}.hasTree`, n.hasTree, o.hasTree)
  eq(`platform ${o.platform}.hasMeta`, n.hasMeta, o.hasMeta)
}

console.log('== linkStatus ==')
const statusMapOld = new Map(rows(oldStatus).map((r: any) => [Number(r.linkStatus), Number(r.c)]))
for (const s of [0, 1, 2, 3]) eq(`linkStatus ${s}`, newStats.statusRows.find(r => r.linkStatus === s)?.c ?? 0, statusMapOld.get(s) ?? 0)

console.log('== sourceType ==')
const sourceMapOld = new Map(rows(oldSource).map((r: any) => [String(r.sourceType), Number(r.c)]))
for (const s of ['crawl', 'manual']) eq(`sourceType ${s}`, newStats.sourceRows.find(r => r.sourceType === s)?.c ?? 0, sourceMapOld.get(s) ?? 0)

console.log('== counts ==')
eq('extractCount', newStats.extractCount, rows(oldExtract)[0].c)
eq('tmdbMissing', newStats.tmdbMissing, rows(oldGaps)[0].tmdbMissing)
eq('notFoundStale(±1 时钟窗口)', newStats.notFoundStale, rows(oldGaps)[0].notFoundStale, 1)
eq('liveNoTree', newStats.liveNoTree, rows(oldGaps)[0].liveNoTree)

// ---- 步骤⑥：findAbnormalPage（与 collectHealthStats 共用 buildGapWhere）口径一致性 ----
// 无 extra 过滤时，各 gap 下钻分页总数应等于对应缺口计数
console.log('== findAbnormalPage 口径一致性（共用 buildGapWhere）==')
const repoB = new (ShareRepository as any)()
eq('下钻 tmdbMissing 总数', (await repoB.findAbnormalPage('tmdbMissing', { current: 1, size: 1 })).count, newStats.tmdbMissing)
eq('下钻 notFoundStale 总数', (await repoB.findAbnormalPage('notFoundStale', { current: 1, size: 1 })).count, newStats.notFoundStale)
eq('下钻 liveNoTree 总数', (await repoB.findAbnormalPage('liveNoTree', { current: 1, size: 1 })).count, newStats.liveNoTree)

// ---- 步骤⑥：KeywordRepository.findRecentUsed 应用侧时间 vs 旧 NOW()-INTERVAL 行数对比 ----
console.log('== keyword 冷却窗口（应用侧时钟 vs DB NOW()）==')
const kwRows = rows(await seq.query(
  `SELECT COUNT(*) AS c FROM pan_crawl_keyword WHERE lastUsedAt >= NOW() - INTERVAL 10 DAY AND status = 'active' AND deletedAt IS NULL`
))
const since = new Date(Date.now() - 10 * 86400_000)
const kwRowsNew = rows(await seq.query(
  `SELECT COUNT(*) AS c FROM pan_crawl_keyword WHERE lastUsedAt >= ? AND status = 'active' AND deletedAt IS NULL`,
  { replacements: [since] }
))
eq('keyword 冷却行数(10天)', kwRowsNew[0].c, kwRows[0].c)

console.log(fail === 0 ? '\n[ALL PASS] 新旧口径全部一致' : `\n[FAIL] ${fail} 项不一致`)
await seq.close()
process.exit(fail === 0 ? 0 : 1)
