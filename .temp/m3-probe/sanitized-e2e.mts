/**
 * 净化审查链路真实验证（Step 5）
 *
 * 找 failed 行（m3 敏感拒审的历史遗留）定向重审，验证：
 *   主审查被 new_sensitive 拒（500）→ 净化重审（标题脱敏+结构统计）→ 真实落 aiReviewStatus
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/sanitized-e2e.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = 'm3'

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { aiReviewService } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js'
)

// 找 failed 行（历史上 m3 new_sensitive 拒审的敏感标题）；TITLE 环境变量可定向指定标题
const failedRows = (await db.models.Share.findAll({
  where: process.env.TITLE ? { title: process.env.TITLE } : { aiReviewStatus: 'failed' },
  paranoid: false,
  attributes: ['id', 'title', 'platform', 'aiReviewStatus'],
  limit: 3
})) as any[]
if (failedRows.length === 0) {
  console.log('无 failed 行可验证')
  process.exit(0)
}
const target = failedRows[0].get({ plain: true })
console.log(`目标: ${target.id} [${target.platform}] ${JSON.stringify(target.title).slice(0, 40)}\n`)

const summary = await aiReviewService.runBatch({ ids: [target.id], apply: true, intervalMs: 300 })
console.log('\n汇总:', JSON.stringify(summary))

const after = (await db.models.Share.findByPk(target.id, {
  attributes: ['id', 'aiReviewStatus', 'aiReviewResult']
})) as any
const s = after?.get({ plain: true })
console.log(`\n跑后: aiReviewStatus=${s?.aiReviewStatus}`)
console.log(`aiReviewResult: ${JSON.stringify(s?.aiReviewResult)?.slice(0, 300)}`)
process.exit(0)
