/**
 * 按演员触发 TMDB 收录轮（薄壳脚本）：直接调 tmdbIngestService.runRound({ personName })
 *
 * 能力来源（2026-11-05）：TmdbIngestService 新增 personName 配置——
 * 片单=TMDB search/person 命中演员 → discover/movie with_cast 分页（热度序，上映<=90天前），
 * 下游冷却/库存过滤/分批建任务行/爬网盘/入库与全球热度轮完全同链路。
 * 同能力已进工作流节点 tmdbIngestRound 与 cron job tmdbIngest 的 configSchema（画布/定时任务表单可配）。
 *
 * 运行（必须 cd 到 app 目录 + --tsconfig，tsx 才能解析被引模块内部的 @/ 别名）：
 *   cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../.temp/tmdb-person-ingest/run.mts "梁家辉" [batchBudget=1] [batchSize=30]
 *
 * 互斥：hasRunningRound() 命中（前缀「TMDB 批量收录」任务行 running）则本轮拒绝启动。
 * 断点续跑：冷却 + 库存过滤天然去重，重复执行自动续量。
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

// 位置自适应：以「含 src/config/db.ts 的目录」为准命中 app 根（脚本在 .temp/ 相对 app 两级，或 app 内任意层级）
function findAppRoot(): string {
  const scriptDir = import.meta.url ? dirname(fileURLToPath(import.meta.url)) : process.cwd()
  const candidates: string[] = []
  let dir = scriptDir
  for (let i = 0; i < 6; i++) {
    candidates.push(resolve(dir, 'backend/apps/crossPlatformBackend'), resolve(dir, 'apps/crossPlatformBackend'), dir)
    dir = dirname(dir)
  }
  for (const c of candidates) {
    if (fs.existsSync(resolve(c, 'src/config/db.ts'))) return c
  }
  throw new Error(`找不到 crossPlatformBackend 根（脚本目录 ${scriptDir}，未命中 src/config/db.ts）`)
}
const APP_ROOT = findAppRoot()
const requireApp = createRequire(resolve(APP_ROOT, 'package.json'))
requireApp('dotenv').config({ path: resolve(APP_ROOT, '.env') })

const fileUrl = (rel: string) => {
  const m = rel.match(/crossPlatformBackend\/(src\/.+)$/)
  return pathToFileURL(resolve(APP_ROOT, m ? m[1] : rel))
}

const PERSON_NAME = process.argv[2] || '梁家辉'
const BATCH_BUDGET = Math.min(20, Math.max(1, Number(process.argv[3] || 1)))
const BATCH_SIZE = Math.min(100, Math.max(10, Number(process.argv[4] || 30)))

console.log(`[plan] 按演员收录: ${PERSON_NAME}，预算 ${BATCH_BUDGET} 批 × ${BATCH_SIZE} 部（连接库: ${process.env.DB_NAME || process.env.DATABASE_NAME || '?'}@${process.env.DB_HOST || '?'}`.replace(/\n/g, ' ') + '）')

const { tmdbIngestService } = await import(
  fileUrl('src/service/PanCrawl/TmdbIngestService.ts') as any
).then(m => ({ tmdbIngestService: m.tmdbIngestService }))

if (await tmdbIngestService.hasRunningRound()) {
  console.error('[abort] 已有「TMDB 批量收录」任务行 running（互斥保护），先等上一轮结束或处理僵尸任务行')
  process.exit(2)
}

const startedAt = Date.now()
const result = await tmdbIngestService.runRound(
  { catalogType: 'movie', personName: PERSON_NAME, targetTotal: 5000, batchBudget: BATCH_BUDGET, batchSize: BATCH_SIZE },
  async (msg, data) => {
    console.log(`[step] ${msg}${data ? ` :: ${JSON.stringify(data)}` : ''}`)
  }
)

console.log('='.repeat(60))
console.log(`[result] ok=${result.ok} ${result.message}`)
console.log(`[result] 片单 ${result.catalogSize} / 冷却跳过 ${result.cooldownSkipped} / 库存跳过 ${result.inventorySkipped} / 待爬 ${result.pendingCount}`)
console.log(`[result] 批次 ${result.executedBatches}：入库 ${result.imported} / 重复 ${result.duplicate} / 失败 ${result.failed}，耗时 ${result.elapsedMinutes} 分钟`)
if (result.failedSamples.length) console.log(`[result] 失败样本:\n  - ${result.failedSamples.join('\n  - ')}`)
console.log(`[done] 总耗时 ${Math.round((Date.now() - startedAt) / 1000)}s`)
process.exit(result.ok ? 0 : 1)
