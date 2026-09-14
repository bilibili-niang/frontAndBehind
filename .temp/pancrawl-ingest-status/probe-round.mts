/**
 * 探针:完整跑一轮 TmdbIngestService.runRound(小预算 1 批 × 10 部),验证
 * 片单拉取 → 冷却/库存过滤 → 分批 → 逐片收录 → 任务行推进 → 终态汇总 全链路。
 * 会真实写生产库(小批量,与服务器脚本并发由 urlHash 去重兜底)。
 * 运行:cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/pancrawl-ingest-status/probe-round.mts
 */
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const requireApp = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
requireApp('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const { tmdbIngestService } = await import(
  pathToFileURL('R:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/PanCrawl/TmdbIngestService.ts').href
)

const result = await tmdbIngestService.runRound(
  { catalogType: 'tv', targetTotal: 30, batchBudget: 1, batchSize: 10 },
  async (msg, data) => console.log('[step]', msg, data ? JSON.stringify(data) : '')
)
console.log('\n[final]', JSON.stringify(result, null, 2))

const progress = await tmdbIngestService.getLiveProgress()
console.log('\n[probe] getLiveProgress =', progress)
process.exit(0)
