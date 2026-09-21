/**
 * P5-8.8 回归窗口 works 边回填（一次性运维脚本）
 *
 * 背景：P5-8.8（42186036，0917）误删 review() 的 works 返回值，runner 的
 * enrichWorks/attachShareFilms 收到空数组——0917~0921（e1800217 修复上线前）入库并
 * 完成审查的资源只挂了主绑定边，works 边（内容清单）缺失。M5 已恢复 works 运输字段。
 *
 * 本脚本对窗口内资源定向重跑 review→enrichWorks→attachShareFilms，只补 film/map 边：
 *   - 不写 aiReviewStatus/aiReviewResult/aiReviewedAt/status/categoryId（审查结论不动）
 *   - review() 输出已带 M5 准入门槛（rejected/dropped 不建边）与 game→RAWG 正 ID
 *   - attachShareFilms 幂等（已有边 findOrCreate 跳过），主绑定边重复挂无副作用
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/backfill-works-edges.mts --dry
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/backfill-works-edges.mts
 *   NODE_ENV=production DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303 ../../node_modules/.bin/tsx ... [--dry]
 * 窗口默认 2026-09-17 00:00 ~ 2026-09-22 00:00（aiReviewedAt，含边界外 3 小时冗余）。
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { codeReviewService } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/CodeReview/index.js'
)
const { enrichWorks } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/enrich.js'
)
const { filmService } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/FilmService/index.js'
)

await db.authenticate()

const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const WINDOW_START = '2026-09-17 00:00:00'
const WINDOW_END = '2026-09-22 00:00:00'

const Share = db.models.Share as any
const ShareFilmMap = db.models.ShareFilmMap as any

const shares: any[] = await Share.findAll({
  where: { aiReviewedAt: { [Op.between]: [WINDOW_START, WINDOW_END] }, aiReviewStatus: { [Op.ne]: null } },
  attributes: ['id', 'title', 'platform', 'tmdbMeta', 'fileTree', 'aiReviewedAt'],
  order: [['aiReviewedAt', 'ASC']]
})
const withTree = shares.filter((s) => s.fileTree?.tree)
console.log(`窗口 ${WINDOW_START} ~ ${WINDOW_END}：已审 ${shares.length}，有文件树 ${withTree.length}${DRY ? '（--dry 不写库）' : ''}`)

if (DRY) {
  for (const s of withTree.slice(0, 10)) console.log(` - ${s.id.slice(0, 8)} ${String(s.title).slice(0, 26)} ${s.aiReviewedAt}`)
  process.exit(0)
}

let done = 0
let noWorks = 0
let attachedShares = 0
let failed = 0
for (const s of withTree) {
  try {
    const meta = s.tmdbMeta ?? null
    const result: any = codeReviewService.review({
      title: String(s.title ?? ''),
      platform: String(s.platform ?? ''),
      tmdbMeta: meta ? { title: meta.title, originalTitle: meta.originalTitle ?? null, mediaType: meta.mediaType, year: meta.year ?? null } : null,
      tree: s.fileTree.tree,
      categories: []
    })
    if (!result || !Array.isArray(result.works) || result.works.length === 0) {
      noWorks++
      continue
    }
    result.franchiseTitle = meta?.title ?? null
    await enrichWorks(result)
    const before = await ShareFilmMap.count({ where: { shareId: s.id } })
    await filmService.attachShareFilms(s.id, meta, result.works as any)
    const after = await ShareFilmMap.count({ where: { shareId: s.id } })
    attachedShares++
    done++
    if (after > before || result.worksCount !== undefined) {
      console.log(`[${done}] ${s.id.slice(0, 8)} ${String(s.title).slice(0, 22)} works=${result.works.length} 边 ${before}→${after}（拒收 ${(result.rejectedWorks ?? []).length} 剔除 ${(result.droppedWorks ?? []).length}）`)
    }
    await new Promise((r) => setTimeout(r, 300))
  } catch (e: any) {
    failed++
    console.log(`[FAIL] ${s.id.slice(0, 8)}: ${String(e?.message || e).slice(0, 80)}`)
  }
}
console.log(`完成：处理 ${done}（其中补边 ${attachedShares}）/ 无 works ${noWorks} / 失败 ${failed}`)
process.exit(0)
