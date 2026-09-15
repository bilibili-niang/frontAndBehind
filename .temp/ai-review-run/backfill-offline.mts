/**
 * 下架存量补审脚本（2026-09-15）
 *
 * 背景：此前全量跑批候选集只筛 status=0（上架中），145 条已下架资源（status=1/2）从未被审查。
 * 本脚本对 aiReviewStatus IS NULL（不筛 status）全量补审，复用 aiReviewService.runBatch
 * （worker 池并发 12 + 小树复检 + 敏感净化重审），apply=true 正式跑语义。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-review-run/backfill-offline.mts 2>&1 | tee ../../../.temp/ai-review-run/backfill.log
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = process.env.AI_REVIEW_PROVIDER || 'm3'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { aiReviewService } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js'
)

const BATCH = Number(process.env.BATCH || 50)
const CONCURRENCY = Number(process.env.CONCURRENCY || 12)
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

// 进程级守卫（同 run.mts：断网等场景捕获等恢复）
process.on('uncaughtException', (e: any) => console.error(`[${ts()}] uncaughtException:`, e?.message || e))
process.on('unhandledRejection', (e: any) => console.error(`[${ts()}] unhandledRejection:`, (e as any)?.message || e))

async function pendingCount() {
  return db.models.Share.count({ where: { aiReviewStatus: null } })
}

async function main() {
  const { pingGateway } = await import(
    '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js'
  )
  await pingGateway()
  console.log(`[${ts()}] 网关探活 OK，开始下架存量补审（不筛 status，apply=true，并发 ${CONCURRENCY}）`)

  let round = 0
  while (true) {
    // 拉全量未审 id（不筛 status，含下架/已删态），按 id 模式批量审
    const rows: any[] = await db.models.Share.findAll({
      where: { aiReviewStatus: null },
      attributes: ['id'],
      order: [['createdAt', 'DESC']]
    })
    if (rows.length === 0) break
    round++
    const ids = rows.map((r: any) => r.id)
    console.log(`[${ts()}] ===== 第 ${round} 轮：剩余 ${ids.length} 条 =====`)
    for (let i = 0; i < ids.length; i += BATCH) {
      const chunk = ids.slice(i, i + BATCH)
      await aiReviewService.runBatch({ ids: chunk, apply: true, concurrency: CONCURRENCY })
    }
    await new Promise(r => setTimeout(r, 3000))
  }
  console.log(`[${ts()}] 补审完成，未审存量清零`)
  await db.close()
}

main().catch(e => { console.error('FATAL', e?.message || e); process.exit(1) })
