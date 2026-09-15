/**
 * 端到端增量审查验证（真实写库：仅 aiReview 三列；apply=false 关闭下架/分类副作用）
 *
 * 验证点（用户需求「已经审查的就不必再审查」）：
 *   1. 跑前待审数 N（status=0 且 aiReviewStatus IS NULL）
 *   2. runBatch({ limit: 2, apply: false }) 真实走 m3 审查 2 条
 *   3. 跑后待审数 = N - 2；被审行 aiReviewStatus 非空
 *   4. 再查候选集：不含刚审的行（断点续跑语义）
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/e2e-batch.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

// .temp 脚本在 app 目录外，ESM 直升解析不到 pnpm 依赖——createRequire 以 cwd（app 目录）为基准解析
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')

// 本地开发配置（端口 3279 那套；连远程生产库）
dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = 'm3'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { aiReviewService } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js'
)
const { currentAdapter, currentModel } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js'
)

const PENDING_WHERE = { status: 0, aiReviewStatus: null }
const pending = () => db.models.Share.count({ where: PENDING_WHERE })

console.log('适配器:', currentAdapter().id, '| 模型:', currentModel())

const before = await pending()
console.log(`[1/4] 跑前待审总数: ${before}`)

const reviewedIds: string[] = []
const origCount = pending
// 拦截候选集查询拿 id：包一层（简单起见直接再查一次 top2 供比对）
const topBefore = await db.models.Share.findAll({
  where: PENDING_WHERE,
  order: [['createdAt', 'DESC']],
  limit: 2,
  attributes: ['id', 'title']
})
for (const r of topBefore) reviewedIds.push(r.id)
console.log('[2/4] 本轮将审（候选集头两条）:', reviewedIds.map((id) => id.slice(0, 8)).join(', '))
void origCount

console.log('[3/4] runBatch（limit=2, apply=false, m3）...')
const summary = await aiReviewService.runBatch({ limit: 2, apply: false, intervalMs: 1000 })
console.log('汇总:', JSON.stringify(summary))

const after = await pending()
console.log(`[4/4] 跑后待审总数: ${after}（预期 ${before - 2}）`)
if (after !== before - 2) {
  console.error('!! 待审数不符合预期')
  process.exit(1)
}

const reviewed = await db.models.Share.findAll({
  where: { id: reviewedIds },
  attributes: ['id', 'aiReviewStatus', 'aiReviewedAt']
})
for (const r of reviewed) {
  const s = r.get({ plain: true }) as any
  if (!s.aiReviewStatus) {
    console.error('!! 已审行 aiReviewStatus 仍为空:', s.id)
    process.exit(1)
  }
  console.log(`已审行 ${s.id.slice(0, 8)} → aiReviewStatus=${s.aiReviewStatus}`)
}

// 断点续跑语义：候选集查询不含已审行
const stillPending = await db.models.Share.count({ where: { ...PENDING_WHERE, id: reviewedIds } })
console.log(`候选集中已审行残留: ${stillPending}（预期 0）`)
if (stillPending !== 0) process.exit(1)

console.log('\n端到端验证全部通过：m3 审查 + 已审跳过 + 断点续跑语义 ✓')
process.exit(0)
