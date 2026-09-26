/**
 * MetaMatchService - 影视元数据手动匹配（多来源，2026-09-09）
 *
 * 2026-09-09 从 TmdbMetaService.searchTmdb/manualBindTmdb 泛化迁出：
 * 搜索/绑定按 source 路由到 MetaProvider（tmdb/bangumi），落库形态统一为 TmdbMetaColumn。
 * 自动富化链路（批量任务/WS 进度/标题匹配）仍归 TmdbMetaService，本 Service 只管手动操作。
 *
 * 2026-09-12 新增：searchAll 全来源并行搜索（手动匹配弹窗一次搜全部平台，单来源失败不炸整体）、
 * customBind 自定义匹配信息（管理员手工填写元数据直接绑定，source='custom'）。
 */
import { BusinessError } from '@behind/utils'
import { detailOnlyLogger } from '@/config/log4j'
import { metaCacheService, metaCacheKeys } from '@/service/Share/MetaCacheService'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import ShareRepository from '@/repository/ShareRepository'
import {
  getMetaProvider,
  providers,
  type MetaSearchResult,
  type SearchableMetaSource
} from '@/service/Share/MetaProvider'
import { shareItemService } from '@/service/Share/ItemService'

/** 单来源搜索结果（含失败状态：allSettled 容错后仍保留来源键位，前端据此渲染 tag 红点/错误提示） */
export interface MetaSourceSearchOutcome extends MetaSearchResult {
  ok: boolean
  error: string | null
}

/** 全来源并行搜索结果（键=可搜索来源，custom 不参与搜索） */
export interface MetaSearchAllResult {
  sources: Record<SearchableMetaSource, MetaSourceSearchOutcome>
}

/** 自定义匹配信息入参（title/mediaType 必填，其余选填） */
export interface CustomMetaInput {
  title: string
  /** item 化（.docs/09-22 §9.1）：与 share_item kind 九枚举对齐，支持全类型手工条目 */
  mediaType: 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other'
  originalTitle?: string | null
  year?: number | null
  posterPath?: string | null
  overview?: string | null
  voteAverage?: number | null
  genres?: string[]
}

export default class MetaMatchService {
  private shareRepo = new ShareRepository()

  /** 搜索影视条目（管理端手动匹配弹窗用，来源可选） */
  async search(
    query: string,
    type: 'movie' | 'tv',
    page = 1,
    source: SearchableMetaSource = 'tmdb'
  ): Promise<MetaSearchResult> {
    if (!query.trim()) throw new BusinessError('请提供搜索关键词', 400)
    return getMetaProvider(source).search(query, type, page)
  }

  /** 全来源并行搜索（手动匹配弹窗 2026-09-12 改版：不再指定来源/类型，一次搜全部平台） */
  async searchAll(query: string, page = 1): Promise<MetaSearchAllResult> {
    if (!query.trim()) throw new BusinessError('请提供搜索关键词', 400)
    const keyword = query.trim()
    const sourceKeys = Object.keys(providers) as SearchableMetaSource[]

    const settled = await Promise.allSettled(
      sourceKeys.map(source => getMetaProvider(source).search(keyword, 'multi', page))
    )

    const result = {} as MetaSearchAllResult['sources']
    sourceKeys.forEach((source, i) => {
      const outcome = settled[i]
      if (outcome.status === 'fulfilled') {
        result[source] = { ...outcome.value, ok: true, error: null }
      } else {
        // 单来源失败只降级该来源（如 bangumi 未配反代），不让整体搜索报错
        const error = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason)
        detailOnlyLogger.warn(`[MetaMatchService] 全平台搜索 ${source} 失败: ${error.slice(0, 200)}`)
        result[source] = { results: [], totalResults: 0, totalPages: 0, ok: false, error }
      }
    })
    return { sources: result }
  }

  /**
   * 指定来源自动刮削（2026-09-13）：资源标题在该来源搜索，取首个结果绑定。
   * 与 manualBind 的差异：不标记 manualMatch——仍属自动链路，后续批量任务可覆盖；
   * TMDB 来源不走此方法（enrichShareNow 有更精细的标题匹配），此处服务 anilist/bangumi。
   */
  async autoEnrichBySource(shareId: string, source: SearchableMetaSource): Promise<TmdbMetaColumn> {
    const share = await this.shareRepo.findById(shareId)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).manualMatch) {
      throw new BusinessError('该资源已手动匹配影视信息，请先解除绑定后再操作', 400)
    }
    const title = ((share as any).title || (share as any).fileTree?.tree?.name || '').trim()
    if (!title) throw new BusinessError('资源无标题，无法自动刮削', 400)

    const result = await getMetaProvider(source).search(title, 'multi', 1)
    const first = result.results[0]
    if (!first) {
      throw new BusinessError(`来源 ${source} 未找到「${title}」的匹配结果，可改用手动匹配挑选`, 404)
    }

    const meta = await getMetaProvider(source).fetchDetail(first.externalId, first.mediaType)
    await this.shareRepo.update(shareId, { tmdbMeta: meta })
    detailOnlyLogger.info(
      `[MetaMatchService] 自动刮削 ${shareId.slice(0, 8)} "${title}" → ${meta.title}(${meta.year}) source=${source} id=${first.externalId}`
    )
    // item 化（.docs/09-22 步骤4，D4）：绑定后镜像修正 share_item 主绑定行（tmdbMeta 照写）
    await shareItemService.syncShareItems(shareId, meta, [])
    return meta
  }

  /** 手动绑定指定来源条目到 share（绑定后自动匹配跳过，manualMatch=true；custom 来源走 customBind）。
   *  options.purgeForeignWorks（0926）：绑定后清空该资源指向其它条目的全部归属边——
   *  管理员判定历史识别为误配时使用；合集资源要保留多作品挂接则不传 */
  async manualBind(
    shareId: string,
    externalId: number,
    mediaType: 'movie' | 'tv' | 'game' | 'book',
    source: SearchableMetaSource = 'tmdb',
    options?: { purgeForeignWorks?: boolean }
  ): Promise<TmdbMetaColumn> {
    // 1. 查询来源平台详情（输出已带 source 标记）
    const meta = await getMetaProvider(source).fetchDetail(externalId, mediaType)

    // 2. 更新 share 记录（设置 manualMatch=true；手动标记统一走列，不再写 tmdbMeta.manualMatched）
    // 同步纠正资源标题：手动绑定是管理员对资源身份的人工断言（爬虫入库标题可能抓错），
    // 且系统没有独立的标题编辑接口——绑定后标题跟随元数据，列表/详情/SEO 一并纠正
    const affected = await this.shareRepo.update(shareId, {
      tmdbMeta: meta,
      manualMatch: true,
      title: meta.title
    })
    if (!affected) throw new BusinessError('分享不存在', 404)

    // 3. 手动重绑 = 推翻旧识别：写库目标为 share_item；跨条目重绑的旧主绑定边由
    //    upsertPrimaryItem 的替换语义摘除（0926：否则资源同时挂在两个作品组，重绑看似没生效）
    // 0922 T5.3：重绑 = 人工推翻旧识别，失效该外部 ID 与旧标题的缓存键，迫使下次自动刮削回源
    void metaCacheService.invalidate(source, metaCacheKeys.id(externalId))
    void metaCacheService.invalidate(source, metaCacheKeys.query(meta.title))
    detailOnlyLogger.info(
      `[MetaMatchService] 手动绑定 ${shareId.slice(0, 8)} → ${meta.title}(${meta.year}) source=${source} id=${externalId}`
    )
    // item 化（0924 自测补漏）：手动绑定同样必须写 share_item 主绑定行——
    // 首页只展示 item，漏写则手动绑定的资源在首页不可见
    const primaryItemId = await shareItemService.syncShareItems(shareId, meta, [])
    if (options?.purgeForeignWorks && primaryItemId) {
      await shareItemService.purgeForeignWorkEdges(shareId, primaryItemId)
    }
    return meta
  }

  /**
   * 自定义匹配信息（2026-09-12）：管理员手工填写元数据直接绑定，不经外部平台。
   * tmdbId 用绑定时的时间戳伪 ID——正数保证 workVersions 的 id>0 校验合法，
   * 唯一性保证各资源在作品聚合中独立成组（不会因固定值被错误归并为同一部作品）。
   */
  async customBind(shareId: string, input: CustomMetaInput, options?: { purgeForeignWorks?: boolean }): Promise<TmdbMetaColumn> {
    const title = input.title.trim()
    if (!title) throw new BusinessError('请提供资源标题', 400)
    if (input.posterPath && !/^https?:\/\//i.test(input.posterPath.trim())) {
      throw new BusinessError('海报地址必须为 http(s) 完整 URL', 400)
    }

    // 伪 ID 稳定化（0924 自测补漏）：同资源重复绑定沿用旧 custom ID——
    // 此前每次 Date.now() 产生新 groupKey → 新旧两条 custom 条目并存、一资源两卡；
    // 沿用旧 ID 后 groupKey 稳定，重绑收敛到同一条目
    const share = await this.shareRepo.findById(shareId, { attributes: ['tmdbMeta'] })
    const oldMeta = ((share?.get?.({ plain: true }) ?? share) ?? {}) as any
    const stableTmdbId =
      oldMeta?.tmdbMeta?.source === 'custom' && Number(oldMeta.tmdbMeta.tmdbId) > 0
        ? Number(oldMeta.tmdbMeta.tmdbId)
        : Date.now()

    const meta: TmdbMetaColumn = {
      tmdbId: stableTmdbId,
      source: 'custom',
      mediaType: input.mediaType,
      title,
      originalTitle: input.originalTitle?.trim() || null,
      releaseDate: null, // 自定义只采集年份，具体日期留空（C 端展示 year 优先）
      year: input.year ?? null,
      posterPath: input.posterPath?.trim() || null,
      backdropPath: null,
      overview: input.overview?.trim() || '',
      voteAverage: input.voteAverage ?? null,
      genres: input.genres?.filter(Boolean) ?? [],
      retrievedAt: new Date().toISOString()
    }

    const affected = await this.shareRepo.update(shareId, {
      tmdbMeta: meta,
      manualMatch: true,
      title: meta.title // 与 manualBind 同理：人工断言身份，标题一并纠正
    })
    if (!affected) throw new BusinessError('分享不存在', 404)

    // 与 manualBind 同理：先摘旧主绑定边再挂新边（顺序不可反，见 manualBind 注释）
    // 0922 T5.3：自定义重绑同样失效标题缓存键（custom 无外部平台详情，伪 ID 键无缓存价值）
    void metaCacheService.invalidate('tmdb', metaCacheKeys.query(meta.title))
    detailOnlyLogger.info(
      `[MetaMatchService] 自定义匹配 ${shareId.slice(0, 8)} → ${meta.title}(${meta.year}) type=${meta.mediaType}`
    )
    // item 化（0924 自测补漏）：同 manualBind，自定义绑定必须写 share_item
    const primaryItemId = await shareItemService.syncShareItems(shareId, meta, [])
    // 重绑=替换语义：resolveItem 的合并只补 null 不改已有标题，这里以人工断言覆盖
    await shareItemService.overwriteCustomPrimary(shareId, meta)
    if (options?.purgeForeignWorks && primaryItemId) {
      await shareItemService.purgeForeignWorkEdges(shareId, primaryItemId)
    }
    return meta
  }
}

export const metaMatchService = new MetaMatchService()
