/**
 * AI 资源审查全量跑批脚本（2026-09-15）
 *
 * 对剩余全部未审资源（候选集 = status=0 且 aiReviewStatus IS NULL，已审天然跳过/断点续跑）
 * 分批调用 aiReviewService.runBatch，逐条实时输出日志（logInfo 直接打 console）。
 *
 * 审查通道：m3（内网 MiniMax-M3，免费）。小树复检（<10M 重探测→AI 判定→删空资源）随服务逻辑自动生效。
 * 处置：apply=true（高置信违法下架 + 分类修正 + 全空资源删除）——正式跑语义。
 *
 * 安全性：
 *   - 随时 Ctrl+C 停止，重跑自动从剩余未审处续（已审不再审）
 *   - LLM 熔断（额度/权限类）自动停止
 *   - 删除均为 paranoid 软删，可恢复
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-review-run/run.mts
 * 落日志文件实时查看：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-review-run/run.mts 2>&1 | tee ../../../.temp/ai-review-run/run.log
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
const { currentAdapter, currentModel } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js'
)

const BATCH = Number(process.env.BATCH || 50)
/**
 * 并发路数：按 .temp/m3-probe/concurrency-probe.mts 实测（2026-09-15，审查同量级负载）：
 * 1→8 路全部 100% 成功，单条摊薄 5128→734ms（6 路）；8 路摊薄回升 808ms 且中位 RTT
 * 3723ms（网关排队）——6 路是收益拐点，按实测取 6。
 */
const CONCURRENCY = Number(process.env.CONCURRENCY || 12)
const ROUND_GAP_MS = 3000
const PENDING = { status: 0, aiReviewStatus: null }
const pendingCount = () => db.models.Share.count({ where: PENDING })

const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

// 进程级守卫：断网（ENETUNREACH 等）会让 dbAppender/Sequelize 抛未捕获异常直接崩进程——
// 捕获后等网络恢复再继续（runBatch 内部单条已兜底 failed，这里只防进程级崩）
process.on('uncaughtException', (e) => {
  console.error(`[${ts()}] 未捕获异常（进程级守卫捕获，10s 后继续）: ${String(e).slice(0, 200)}`)
  setTimeout(() => {}, 10000)
})
process.on('unhandledRejection', (e) => {
  console.error(`[${ts()}] 未处理 Promise 拒绝（进程级守卫捕获，10s 后继续）: ${String(e).slice(0, 200)}`)
  setTimeout(() => {}, 10000)
})

console.log(`[${ts()}] ===== AI 审查全量跑批启动 =====`)
console.log(`[${ts()}] 通道: ${currentAdapter().id}（${currentAdapter().label}）| 模型: ${currentModel()} | 批大小: ${BATCH} | 并发: ${CONCURRENCY} | apply: true`)

const preCheck = await aiReviewService.preCheck()
if (!preCheck.ok) {
  console.error(`[${ts()}] LLM 连通性预检失败，退出: ${preCheck.reason}`)
  process.exit(1)
}
console.log(`[${ts()}] LLM 探活通过`)

let round = 0
const totalStats: Record<string, number> = {}
for (;;) {
  const remaining = await pendingCount()
  if (remaining === 0) {
    console.log(`[${ts()}] 全部审查完成，累计: ${JSON.stringify(totalStats)}`)
    break
  }
  round++
  console.log(`\n[${ts()}] ===== 第 ${round} 轮 ===== 剩余待审 ${remaining} 条`)

  let summary
  try {
    summary = await aiReviewService.runBatch({ limit: BATCH, apply: true, intervalMs: 300, concurrency: CONCURRENCY })
  } catch (e: any) {
    console.error(`[${ts()}] 轮次异常终止: ${String(e?.message || e)}`)
    break
  }
  for (const [k, v] of Object.entries(summary.stats)) totalStats[k] = (totalStats[k] || 0) + v

  if (summary.aborted) {
    console.error(`[${ts()}] LLM 熔断中止（额度/权限类），已完成的累计: ${JSON.stringify(totalStats)}`)
    break
  }
  if (summary.total === 0) {
    // 无待审但 remaining>0：可能是并发触发/异常态，避免死循环
    console.warn(`[${ts()}] 本轮 0 条但仍有剩余 ${remaining}，停止避免死循环`)
    break
  }
  const after = await pendingCount()
  console.log(
    `[${ts()}] 第 ${round} 轮完成: ${JSON.stringify(summary.stats)} | 累计: ${JSON.stringify(totalStats)} | 剩余 ${after}`
  )
  await new Promise((r) => setTimeout(r, ROUND_GAP_MS))
}

console.log(`\n[${ts()}] ===== 跑批结束 ===== 累计状态分布: ${JSON.stringify(totalStats)}`)
process.exit(0)
