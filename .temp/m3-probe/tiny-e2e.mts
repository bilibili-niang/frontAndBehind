/**
 * 小树复检真实链路验证（Step D）
 *
 * 找一条「未审 + totalSize<10M」的真实资源走 runBatch 全链路：
 *   重探测（verifyPanLink 真实打平台）→ 仍小则 AI 判定（真实 m3）→ apply 决定是否删除
 * 打印跑前/跑后的 fileTree 变化与 aiReviewStatus，验证各分支真实行为。
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   APPLY=0 ../../node_modules/.bin/tsx ../../../.temp/m3-probe/tiny-e2e.mts   # 只读验证（默认）
 *   APPLY=1 ../../node_modules/.bin/tsx ../../../.temp/m3-probe/tiny-e2e.mts   # 允许真实删除（软删可恢复）
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
const { Op } = requireFromApp('sequelize') as typeof import('sequelize')
dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = 'm3'

const APPLY = process.env.APPLY === '1'
const TINY = 10 * 1024 * 1024
/** 目标筛选：totalSize 上限（默认全量小树阈值；可传 1024 等更小值专挑空资源） */
const LT = Number(process.env.LT || TINY)

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { aiReviewService } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js'
)

// 候选：ID 直指定（优先）；否则上架 + 未审 + 平台直出 totalSize 有值且 <LT（按 createdAt 倒序取最新一条）
const rows = process.env.ID
  ? ((await db.models.Share.findAll({
      where: { id: { [Op.like]: `${process.env.ID}%` } },
      limit: 1
    })) as any[])
  : ((await db.models.Share.findAll({
      where: {
        status: 0,
        aiReviewStatus: null,
        'fileTree.totalSize': { [Op.and]: [{ [Op.ne]: null }, { [Op.lt]: LT }] }
      },
      order: [['createdAt', 'DESC']],
      limit: 1
    })) as any[])

if (rows.length === 0) {
  console.log('未找到 totalSize<10M 的未审资源（可能都已处理或都无 totalSize）')
  process.exit(0)
}

const target = rows[0].get({ plain: true })
const id8 = target.id.slice(0, 8)
console.log(`目标资源 ${id8}: ${target.title}`)
console.log(`  platform=${target.platform} totalSize=${target.fileTree?.totalSize} fileCount=${target.fileTree?.fileCount} probedAt=${target.fileTree?.probedAt}`)
console.log(`  apply=${APPLY}（${APPLY ? '允许真实删除（软删）' : '只读：判定为真也不删，走正常审查'}）\n`)

const summary = await aiReviewService.runBatch({ ids: [target.id], apply: APPLY, intervalMs: 500 })
console.log('\n汇总:', JSON.stringify(summary))

const after = (await db.models.Share.findOne({
  where: { id: target.id },
  paranoid: false,
  attributes: ['id', 'aiReviewStatus', 'fileTree', 'deletedAt', 'status']
})) as any
const a = after?.get({ plain: true })
console.log('\n跑后状态:')
console.log(`  aiReviewStatus=${a?.aiReviewStatus}`)
console.log(`  deletedAt=${a?.deletedAt ?? '(未删)'}  status=${a?.status}`)
console.log(`  fileTree.totalSize=${a?.fileTree?.totalSize}  probedAt=${a?.fileTree?.probedAt}`)
console.log(`  fileTree 变化: ${a?.fileTree?.probedAt !== target.fileTree?.probedAt ? '已重探测更新 ✓' : '未变'}`)
process.exit(0)
