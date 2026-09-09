/**
 * TMDB 元数据批量补全：直调项目正式入口 tmdbMetaService.batchEnrich，
 * 分批循环跑完「tmdbMeta IS NULL（非手动匹配）+ notFound 过期」的全部存量。
 * 凭据走 cron_config 表 tmdb_config 键（无需额外配置）；TMDB 请求走 fixedIp 直连 workaround。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-meta-backfill/tmdb-batch-enrich.mts [最大总条数默认200]
 * 注意：勿设 NODE_ENV=development（会连本地 birthdayDb）
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// 必须在动态 import @/config/db 之前加载 .env（ESM 静态 import 会抢跑）
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

// @/ 别名靠 --tsconfig 解析；先注册模型再动 service
await import('@/config/db')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService')

const MAX_TOTAL = Number(process.argv[2] || 200)
const BATCH = 20
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)

async function main() {
  // 先连通性自检，失败直接停（避免 batchEnrich 早停循环空转）
  const test = await tmdbMetaService.testConfig()
  log(`TMDB 连通性: ${test.success ? 'OK' : 'FAIL'} ${test.message} (${test.durationMs}ms)`)
  if (!test.success) process.exit(1)

  let totalDone = 0
  const summary = { enriched: 0, notFound: 0, failed: 0, rounds: 0 }

  while (totalDone < MAX_TOTAL) {
    const report = await tmdbMetaService.batchEnrich(BATCH)
    summary.rounds++
    summary.enriched += report.enriched
    summary.notFound += report.notFound
    summary.failed += report.failed
    totalDone += report.total
    log(`第${summary.rounds}批: 处理${report.total} 成功${report.enriched} 未匹配${report.notFound} 失败${report.failed}${report.earlyStopped ? ' [早停]' : ''}`)
    // 早停 = TMDB 故障或连续异常，继续循环没意义
    if (report.earlyStopped) { log('触发早停，终止循环'); break }
    // 本批没有可处理目标了
    if (report.total === 0) { log('无待处理目标，完成'); break }
    if (totalDone < MAX_TOTAL) await new Promise(r => setTimeout(r, 1000))
  }

  console.log(`\n=== TMDB 补全汇总 ===\n共处理 ${totalDone} 条（${summary.rounds} 批）| 富化成功 ${summary.enriched} | 未匹配 ${summary.notFound} | 失败 ${summary.failed}`)
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
