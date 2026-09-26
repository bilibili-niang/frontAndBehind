/**
 * 代码审查执行器——爬取入库后自动审查（fire-and-forget）
 *
 * 来源：.docs/09-15/AI审查代码化与多作品展示需求.md §6
 * persistResource 写入成功后调用 enqueue(share)：串行队列防并发 TMDB 富化冲击，
 * 审查/富化/落库任一环节异常只记日志，绝不阻断爬取主流程。
 * 写入边界与批量审查一致：只写 aiReview* 三列 + apply 处置（status=1 / categoryId）。
 */
import { info as logInfo, error as logError } from '@/config/log4j'
import db from '@/config/db'
import { codeReviewService } from './index'
import { mapStatus, TH_CATEGORY } from './status'
import { enrichWorks } from '../AiReviewService/enrich'
import { detectTreeContentKind } from '../AiReviewService/treeKind'
import { shareItemService } from '@/service/Share/ItemService'

class CodeReviewRunner {
  /** 进程内串行队列：多任务并发爬取时逐条消费，防 TMDB 突发流量 */
  private queue: Promise<unknown> = Promise.resolve()
  private pending = 0
  /** 分类枚举进程内缓存（分类表极少变动） */
  private categoriesCache: Array<{ slug: string; name: string }> | null = null
  private categoriesCacheAt = 0

  /** 入队一条资源的自动审查（不 await，内部自吞异常） */
  enqueue(share: { id: string; title: string; platform: string; tmdbMeta: any; fileTree: any; manualMatch?: boolean }): void {
    this.pending++
    this.queue = this.queue
      .then(() => this.run(share))
      .catch((e: any) => logError(`[CodeReview] 爬取资源自动审查异常 ${String(share?.title || '').slice(0, 40)}: ${String(e?.message || e).slice(0, 160)}`))
      .finally(() => {
        this.pending--
      })
  }

  pendingCount(): number {
    return this.pending
  }

  private async loadCategories(): Promise<Array<{ id: string; slug: string; name: string }>> {
    if (this.categoriesCache && Date.now() - this.categoriesCacheAt < 5 * 60 * 1000) return this.categoriesCache
    const ShareCategory = db.models.ShareCategory
    const rows: any[] = ShareCategory ? await ShareCategory.findAll({ attributes: ['id', 'slug', 'name'] }) : []
    this.categoriesCache = rows.map((r: any) => r.toJSON())
    this.categoriesCacheAt = Date.now()
    return this.categoriesCache
  }

  private async run(share: { id: string; title: string; platform: string; tmdbMeta: any; fileTree: any; manualMatch?: boolean }): Promise<void> {
    const Share = db.models.Share
    if (!Share) return
    // 已审过（含批量任务并行期）不重跑；无树保持未审（留给批量任务候选集/人工）
    const tree = share.fileTree?.tree ?? null
    if (!tree) return
    const fresh = await Share.findByPk(share.id, { attributes: ['id', 'aiReviewStatus'] })
    if (!fresh || fresh.aiReviewStatus) return

    const meta = share.tmdbMeta
    const result = codeReviewService.review({
      title: share.title || '',
      platform: share.platform || '',
      tmdbMeta: meta ? { title: meta.title, originalTitle: meta.originalTitle ?? null, mediaType: meta.mediaType, year: meta.year ?? null } : null,
      tree,
      categories: await this.loadCategories()
    })
    if (!result) return

    // M5 回填：系列名传给富化（单元标题为相对部名时用「系列名+标题」重搜 TMDB）
    result.franchiseTitle = meta?.title ?? null
    // 0926 误配治理：树形态硬约束（游戏树的 movie/tv 单元改走 RAWG 路由，防同名影视误配）
    const treeKind = detectTreeContentKind(tree)
    result.treeKind = treeKind
    await enrichWorks(result, treeKind)
    const status = mapStatus(result, Boolean(share.manualMatch))

    // 三级模型挂接（P1，.docs/09-16/资源影片作品三级模型需求.md §8）：
    // enrichWorks 走 film/map 富化后挂 share_film/share_film_map 边；复用本串行队列（纯 DB 写，无 TMDB 请求）；
    // P5-8.8：必须在写库前剥除 result.works/worksCount，否则 aiReviewResult JSON 仍含这两个字段
    // M5-1/M5-4：rejectedWorks/droppedWorks 审计条目补 shareId 后随 aiReviewResult 落库（PRD 字段约定）
    // item 化双写（.docs/09-22 步骤4）
   await shareItemService.syncShareItems(share.id, meta ?? null, (Array.isArray(result.works) ? result.works : []) as any)
    for (const r of ((result as any).rejectedWorks ?? []) as Array<Record<string, unknown>>) r.shareId = share.id
    for (const d of ((result as any).droppedWorks ?? []) as Array<Record<string, unknown>>) d.shareId = share.id
    delete (result as any).works
    delete (result as any).worksCount

    const update: Record<string, unknown> = { aiReviewStatus: status, aiReviewResult: result, aiReviewedAt: new Date() }
    if (status === 'offline_illegal') update.status = 1
    if (result.category !== 'other' && (result.categoryConfidence as number) >= TH_CATEGORY) {
      const cat = (await this.loadCategories()).find((c) => c.slug === result.category)
      if (cat) update.categoryId = cat.id
    }
    await Share.update(update, { where: { id: share.id } })
    logInfo(`[CodeReview] 自动审查 ${status} ${String(share.title || '').slice(0, 40)} cat=${result.category} match=${result.match} legal=${result.legal}`)
  }
}

export const codeReviewRunner = new CodeReviewRunner()
