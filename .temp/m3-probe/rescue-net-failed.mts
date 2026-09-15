/**
 * 救回断网误标 failed 的行 v2（2026-09-15 12:55 网络瞬断）
 *
 * 时间窗口匹配失败（时区换算不稳），改从 run.log 提取的标题清单精确匹配：
 * 只清「标题命中清单 且 aiReviewStatus='failed'」的行，回候选集重审。
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/rescue-net-failed.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
// 模型注册靠装饰器扫描（AiReviewService import 链路触发），独立 import db.models 为空
await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js')

// 从 run.log 提取的断网误标标题（12:55:13~12:55:37 窗口内的「单条审查失败」）
const TITLES = [
  '欧洲歌唱大赛', '指定幸存者', '绿巨人浩克', '图书馆员', '喜宴',
  '黑寡妇', '首席女法医', '钢铁侠与美国队长：英雄集结', '蜘蛛侠：英雄归来',
  '王牌保安', '犯罪现场调查', '浩克', '无敌浩克', '挑战大师',
  '尚气与十环传奇', '复仇者联盟', '基普斯基眼中的世界'
]

const failedRows = (await db.models.Share.findAll({
  where: { aiReviewStatus: 'failed', title: TITLES },
  attributes: ['id', 'title', 'aiReviewedAt']
})) as any[]

console.log(`标题命中且当前仍为 failed: ${failedRows.length} 条`)
const ids: string[] = []
for (const r of failedRows) {
  const s = r.get({ plain: true })
  ids.push(s.id)
  console.log(`   ${s.id.slice(0, 8)} ${s.aiReviewedAt ? new Date(s.aiReviewedAt).toLocaleString('zh-CN', { hour12: false }) : '-'} ${String(s.title).slice(0, 30)}`)
}

if (ids.length === 0) {
  console.log('无可救回的行（可能已被清理或已重审）')
  process.exit(0)
}

const [affected] = await db.models.Share.update(
  { aiReviewStatus: null, aiReviewResult: null, aiReviewedAt: null },
  { where: { id: ids } }
)
console.log(`\n已清标记 ${affected} 条，将回候选集重新审查`)
process.exit(0)
