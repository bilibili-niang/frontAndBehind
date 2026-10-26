/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import { Sequelize, Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import { shareItemService, isPrimaryItemRow } from '@/service/Share/ItemService'
import Share from '@/schema/share/Share'
import ShareItem from '@/schema/share/ShareItem'
import ShareItemMap from '@/schema/share/ShareItemMap'
import ShareTagMap from '@/schema/share/ShareTagMap'
import ShareFilmMap from '@/schema/share/ShareFilmMap'
import { workKeyOfGroupKey } from '@/service/Share/shared/itemGroupKey'
import { worksCacheState, registerWorksRebuild, invalidateWorksCache, getVersionsCache, setVersionsCache, type WorksAggregateRow } from '@/service/Share/shared/worksCache'
import { type ShareListParams } from '@/service/Share/ShareService/query'
import { SHARE_STATUS, TMDB_GENRE_WHITELIST } from '@/config/shareEnums'
import { buildShareListWhere } from './query'
import { partitionSoftDeletable } from './batchRemove'
import { shareTagService } from '@/service/Share/ShareTagService'
import { BusinessError } from '@behind/utils'
import { invalidateSitemapCache } from '@/service/Share/SeoSitemapService'
import seq from '@/config/db'
import { gzipSync, gunzipSync } from 'node:zlib'
import CronConfigRepository from '@/repository/CronConfigRepository'
import { info as logInfo, warn as logWarn } from '@/config/log4j'

/** 落地页聚合缓存 TTL：统计数字允许分钟级延迟（landingSummary stale-while-revalidate） */
const LANDING_CACHE_TTL_MS = 5 * 60 * 1000
/** 首页影片聚合缓存 TTL（listItems SWR，2026-10-04；与 landing 同为分钟级延迟先例） */
const WORKS_CACHE_TTL_MS = 5 * 60 * 1000
/** works 聚合快照：落 cron_config KV（gzip+base64），跨重启免冷构建。
 * 契约版本变更换版本号，旧快照自然失效（铁律：不写格式兼容代码） */
const WORKS_SNAPSHOT_KEY = 'share:worksAggregateSnapshot'
const WORKS_SNAPSHOT_VERSION = 2
/** 快照落库节流：只为桥接重启窗口，不值得每次 5 分钟重算都全量写库 */
const WORKS_SNAPSHOT_MIN_INTERVAL_MS = 30 * 60 * 1000
/** 快照成员行投影白名单：拼卡/代表比较器只消费这些字段。全列版（findWorkShareRowsThin
 * 含 url(2000)/aiReviewResult JSON）实测 65.4MB JSON / 21.3MB base64——超 MEDIUMTEXT，
 * 且 1.9G 主机启动时 parse 65MB JSON 有 OOM 风险。改消费面须同步改此清单并 bump 版本号 */
const WORKS_SNAPSHOT_MEMBER_FIELDS = ['id', 'platform', 'extractCode', 'linkStatus', 'viewCount', 'fileCountPath', 'totalSizePath', 'source'] as const
/** 随机推荐批次缓存 TTL（sort=random，2026-10-11；热门区降为批次级随机） */
const RANDOM_CACHE_TTL_MS = 60 * 1000

/** JSON_OBJECT 投影数值安全转换（tmdbMetaCard 子字段为字符串，前端契约要 number）。
 * null/undefined/空串返回 null 而非 0——Number(null)=0 曾让无评分条目显示「0.0 分」（0925 实测） */
function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** 0922 T2.1：组内各版本 fileTree.totalSize 之和（无树/无投影成员计 0；全组无树返回 null） */
function sumTotalSize(members: Array<Record<string, any>>): number | null {
  let sum = 0
  let hit = false
  for (const m of members ?? []) {
    const n = Number((m as any)?.totalSizePath)
    if (Number.isFinite(n) && n > 0) {
      sum += n
      hit = true
    }
  }
  return hit ? sum : null
}

/**
 * 首页条目卡字段投影（0923-item-normalize 规范化后直分页条目表；仓储纪律显式 attributes 不 SELECT *）。
 * genres 仅 genre 内存筛选路径需要，由调用方另行追加
 */
const ITEM_CARD_ATTRIBUTES: string[] = [
  'id', 'groupKey', 'title', 'kind', 'seasonNumber', 'externalSource', 'externalId',
  'year', 'posterPath', 'voteAverage', 'createdAt'
]

/** genres JSON 字段防御性归一（mysql2 对 JSON 列一般回数组，兼容历史字符串形态） */
function toGenreArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String)
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v)
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return []
    }
  }
  return []
}

/**
 * FR-1 首页文件树门槛过滤（仅 C 端公开列表）：
 * JSON 路径 `'fileTree.tree' != null` 生成 `json_unquote(json_extract(...)) != 'null'`，
 * 双判 SQL NULL 与 JSON null（探测过但 tree=null 的资源如百度 -21 处罚态也算无树）。
 * JSON_EXTRACT 无索引全表扫——当前量级（数百行）可接受，过万需生成列+索引（需求 §3.5）
 */

export default class ShareService {
  private shareRepo: ShareRepository
  /** landingSummary 进程内缓存（stale-while-revalidate，见方法注释） */
  private landingCache: {
    data: { stats: { totalShares: number; movieCount: number }; platforms: Array<{ platform: string; count: number }> }
    at: number
    refreshing: Promise<void> | null
  } | null = null
  /** 首页影片聚合缓存（2026-10-04 列表接口极致优化）：works[] 全量组装（条目全扫+去季分组+
   *  代表挑选+热度汇总+成员资源行并轨）实测服务端 5.4s——15k 条目跨网拉回 + 15k-id IN 边批查 +
   *  8k-id IN 资源批查三趟跨网往返；而筛选（kw/genre/年份/平台/标签）与排序全部可对内存 works[] 进行。
   *  landing 同款 SWR：TTL 内纯内存零 DB（毫秒级），过期后台重算先返旧值；数据变更最迟 5 分钟可见
   *  （首页聚合允许分钟级延迟，与 landingSummary 同一先例）。
   *  2026-10-11 状态下沉 shared/worksCache：写路径失效（invalidateWorksCache）要被
   *  ShareItemService 触达，直接互引会 service↔service 循环依赖 */
  /** 随机推荐批次缓存（sort=random，TTL 内同批返回；见 list 方法注释） */
  private randomCache: { data: Awaited<ReturnType<ShareService['computeList']>>; at: number } | null = null
  private worksSnapshotRepo = new CronConfigRepository()
  /** 快照节流水位（进程内；0=本进程尚未落过，首次必落） */
  private worksSnapshotSavedAt = 0

  constructor() {
    this.shareRepo = new ShareRepository()
    // 写路径失效入口（shared/worksCache.invalidateWorksCache）触发到这里：置过期标记后走同一
    // getWorksAggregate——过期分支开后台重算先返旧值，冷启动分支共享 building，读路径零改动
    registerWorksRebuild(() => {
      void this.getWorksAggregate()
    })
  }

  /**
   * 列表（分页 + 筛选 + 排序；公开调用方由 Controller 固定来源和状态）
   *
   * sort 白名单映射（FR-4）：拒绝任意列名防注入；所有排序追加 id 次级键，
   * 保证同值行分页稳定（爬取资源 createdAt 同秒入库大量存在）
   * publicScope（FR-1）：仅 C 端公开列表传 true——附加「有文件树」硬过滤，
   * 管理端不传看全量（无树资源留给管理员补探测/找回码）
   */
  async list(query: ShareListParams) {
    // sort=random（landing 热门资源区唯一调用方）：ORDER BY RAND() 全候选 filesort
    // （公开口径 2.7w 候选内网实测 4s+，量级注释停留在 3k 时代）——随机区降为批次级随机
    // （60s 换一批，landingSummary 同款缓存先例），TTL 内命中毫秒级
    if (query.sort === 'random') {
      const cached = this.randomCache
      if (cached && Date.now() - cached.at < RANDOM_CACHE_TTL_MS) return cached.data
      const data = await this.computeList(query)
      this.randomCache = { data, at: Date.now() }
      return data
    }
    return this.computeList(query)
  }

  private async computeList(query: ShareListParams) {
    const where: any = buildShareListWhere(query)
    if (query.tagIds?.length) {
      const taggedIds = await shareTagService.findShareIdsByAllTags(query.tagIds)
      if (!taggedIds?.length) {
        return { records: [], total: 0, current: query.current || 1, size: query.size || 20, pages: 0 }
      }
      where.id = { [Op.in]: taggedIds }
    }
    if (query.publicScope) {
      // HAS_TREE 门槛（2026-10-04 生成列化）：hasTree 真列替代 fileTree JSON 双判
      where[Op.and] = [...((where[Op.and] as unknown[]) ?? []), Sequelize.literal('`share`.`hasTree` = 1')]
    }
    const SORT_WHITELIST: Record<string, any> = {
      createdAt: 'createdAt',
      created_at: 'createdAt',
      viewCount: 'viewCount',
      view_count: 'viewCount',
      updatedAt: 'updatedAt',
      updated_at: 'updatedAt',
      // R5 评分排序：tmdbMeta JSON 列（未富化行 rating 为 NULL 排在后）；
      // JSON 函数取值走 ORM fn 表达式（fn 组合是官方抽象层，非裸 SQL 字符串）
      rating: Sequelize.fn('JSON_EXTRACT', Sequelize.col('tmdbMeta'), Sequelize.literal("'$.rating'"))
    }
    const sortField = query.sort ? SORT_WHITELIST[query.sort] : undefined
    // 管理端表头方向排序：descs/ascs 命中白名单才生效（未命中键静默回退默认排序，
    // 防任意列名注入），显式传了表头排序时优先于 C 端 sort 单参
    const headerSortField = query.descs
      ? SORT_WHITELIST[query.descs]
      : query.ascs
        ? SORT_WHITELIST[query.ascs]
        : undefined
    const headerSortDir = query.descs ? 'DESC' : 'ASC'
    // 0922 落地页随机推荐：sort=random 走 ORDER BY RAND()（当前量级 3k 行全表排序无压力；
    // fn 是官方抽象层非裸 SQL。随机排序无方向语义，单元素数组不加 DESC/ASC）
    const order: any[] =
      query.sort === 'random'
        ? [[Sequelize.fn('RAND')]]
        : headerSortField
          ? [[headerSortField, headerSortDir], ['id', 'ASC']]
          : [[sortField || 'createdAt', 'DESC'], ['id', 'ASC']]

    const page = await this.shareRepo.listParallel(
      { current: query.current || 1, size: query.size || 20 },
      {
        where,
        order,
        // C 端公开口径（status+hasTree 等值 + sourceType IN）强制覆盖索引：优化器自选
        // idx_share_status_createdAt 会 9.4k 行逐行回表（撞大 JSON 行页）实测内网 4.8s，
        // 覆盖索引 (sourceType,status,hasTree,createdAt,id,deletedAt) 实测内网 ~0.5s（2026-10-11）；
        // deletedAt 入索引后 id 阶段全覆盖零回表，EXPLAIN ANALYZE 0.58ms（当晚实测）
        forceIndex: query.publicScope ? 'idx_share_sourceType_status_hasTree_createdAt_id' : undefined,
        // 0929 优化（实测 fileTree 长尾 468KB 致 SELECT * 分页 582ms → 瘦列 63ms）：列表剔除 fileTree 全文，
        // 以 hasTree 布尔投影替代（前端提取码派生态只需 tree 存在性）；软删行可见开关同前
        // 2026-10-04 极致优化：COUNT 与 SELECT 并行（findAndCountAll 内部串行，墙钟=和 → 并行=最大值）；
        // tmdbMeta 经 JSON_REMOVE 剔除 overview/backdropPath——列表/卡片不消费这两个大字段；
        // aiReviewResult 只投影列表消费的 kind + rejectedWorksCount（原审计 JSON 占列表载荷 51%，
        // size=1000 时 ~390KB；完整审计走条目详情，列表 hover 只需类型与未采纳数）
        attributes: {
          exclude: ['fileTree', 'tmdbMeta', 'aiReviewResult'],
          include: [
            // 2026-10-04 生成列化：hasTree 真列（原 JSON 双判 literal）
            [Sequelize.literal('`share`.`hasTree` = 1'), 'hasTree'],
            [Sequelize.fn('JSON_REMOVE', Sequelize.col('tmdbMeta'), Sequelize.literal("'$.overview'"), Sequelize.literal("'$.backdropPath'")), 'tmdbMeta'],
            [Sequelize.fn('JSON_OBJECT',
              Sequelize.literal("'kind'"), Sequelize.fn('JSON_UNQUOTE', Sequelize.fn('JSON_EXTRACT', Sequelize.col('aiReviewResult'), Sequelize.literal("'$.kind'"))),
              Sequelize.literal("'rejectedWorksCount'"), Sequelize.fn('JSON_LENGTH', Sequelize.fn('JSON_EXTRACT', Sequelize.col('aiReviewResult'), Sequelize.literal("'$.rejectedWorks'")))
            ), 'aiReviewResult']
          ]
        },
        ...((query.withDeleted || query.deleted === true) ? { paranoid: false } : {})
        // 0929 用户拍板：管理列表（withDeleted）放开软删行可见（deletedAt 非空，前端「已删除」徽章 + 还原）；
        // 0929 进阶：deleted=true（筛软删行）隐含放开——否则 paranoid 默认过滤先吃掉 deletedAt 非空行恒查空；
        // C 端 publicScope 不传维持 paranoid 默认过滤。软删行恢复走 adminRestore（restore 清 deletedAt + 复位上架）
      }
    )
    // 嵌入标签（一次查询避免 N+1）
    const tagMap = await shareTagService.getTagsForShares((page.records as any[]).map(r => r.id))
    return {
      ...page,
      records: (page.records as any[]).map(r => ({ ...r.get({ plain: true }), tags: tagMap.get(r.id) ?? [] }))
    }
  }

  /**
   * C 端落地页聚合数据（公开，2026-09-29 用户需求「首页数据独立接口+非常快」）：
   * 背书统计与平台条一次拿齐（省一个 RTT），进程内缓存 5 分钟——
   * countPlatformGroups 的公开口径含 fileTree JSON 判断吃不到索引，实时查询每次几百 ms，
   * 而统计数字允许分钟级延迟，不值得每个访客都真查。
   * 缓存策略 stale-while-revalidate：过期先返回旧值并后台重算，用户请求永不等待真查询；
   * 冷启动（重启后首击）同步算一次，此后命中缓存毫秒级返回。
   */
  async landingSummary() {
    const cached = this.landingCache
    if (cached) {
      if (Date.now() - cached.at >= LANDING_CACHE_TTL_MS && !cached.refreshing) {
        cached.refreshing = this.computeLandingSummary()
          .then((data) => {
            this.landingCache = { data, at: Date.now(), refreshing: null }
            logInfo('[ShareService] landingSummary 缓存已刷新')
          })
          .catch((e) => {
            // 刷新失败保留旧值，下个请求重试；旧值继续服役直到成功
            cached.refreshing = null
            logWarn(`[ShareService] landingSummary 后台刷新失败（沿用旧值）: ${(e as Error).message}`)
          })
      }
      return cached.data
    }
    const data = await this.computeLandingSummary()
    this.landingCache = { data, at: Date.now(), refreshing: null }
    return data
  }

  private async computeLandingSummary() {
    const [stats, platforms] = await Promise.all([this.shareRepo.stats(), this.shareRepo.countPlatformGroups()])
    // platformCount 不下放：前端「覆盖网盘平台」数字与平台条同源（platforms.length，
    // 0919 口径修复）；stats 的 distinct 全口径含 OTHER，与平台条条数自相矛盾
    return {
      stats: { totalShares: stats.totalShares, movieCount: stats.movieCount },
      platforms
    }
  }

  /** C 端落地页统计（公开）：仅统计上架资源，软删由 paranoid 自动过滤 */
  async stats() {
    return this.shareRepo.stats()
  }

  /** 平台筛选选项（公开口径）：库内实际有资源的平台 + 数量，供作品广场筛选下拉动态生成 */
  /**
   * C 端平台条（2026-10-04 列表接口极致优化第二轮）：countPlatformGroups 带 HAS_TREE
   * JSON 判定（fileTree 全列解析，20k 行全扫）实测 225-235ms/次——平台条容忍分钟级延迟，
   * 并入 landing SWR 缓存同一次重算（landingSummary 本就调它），TTL 内毫秒级
   */
  async listPlatforms() {
    const summary = await this.landingSummary()
    return summary.platforms
  }

  /** 管理端平台选项（0925）：全量口径，见 countPlatformGroupsAdmin */
  async listPlatformsAdmin() {
    return this.shareRepo.countPlatformGroupsAdmin()
  }

  /** 后台详情（不增加浏览量，保留管理字段；含软删行） */
  async adminDetail(id: string) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    const data = share.toJSON() as any
    return {
      id: data.id,
      title: data.title,
      url: data.url,
      urlHash: data.urlHash,
      platform: data.platform,
      extractCode: data.extractCode,
      status: data.status,
      linkStatus: data.linkStatus,
      linkCheckedAt: data.linkCheckedAt,
      linkCheckReason: data.linkCheckReason,
      viewCount: data.viewCount,
      sourceType: data.sourceType,
      taskId: data.taskId,
      searchQuery: data.searchQuery,
      source: data.source,
      fileTree: data.fileTree,
      tmdbMeta: data.tmdbMeta,
      // 手动匹配标记（2026-10-03 手动匹配弹窗「当前匹配」区块依赖；此前投影漏带，
      // 弹窗经管理端详情刷新后解除绑定按钮恒不显示）
      manualMatch: data.manualMatch,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      deletedAt: data.deletedAt,
      tags: await shareTagService.getShareTags(id),
      // P5-8.6：详情页"包含作品"区数据从 film/map 投影（替代原 aiReviewResult.works JSON 字段）
      worksFilms: await this.shareRepo.findShareWorks(id),
      // 资源当前挂载的作品条目边（2026-10-03 手动匹配弹窗「当前匹配」区块数据源；
      // 与 C 端 detail 的 shareItems 同源 listShareItems），isPrimary=主绑定条目标注
      shareItems: (await shareItemService.listShareItems(id)).map(it => ({
        ...it,
        isPrimary: isPrimaryItemRow(it as unknown as Parameters<typeof isPrimaryItemRow>[0], data.tmdbMeta)
      }))
    }
  }

  /** R6 搜索建议（公开）：title LIKE 去重，仅回头部展示字段，LIMIT 10 */
  async suggest(kw: string) {
    const keyword = kw?.trim()
    if (!keyword) return []
    const rows = await this.shareRepo.findSuggestRows(keyword, 10)
    // 同名去重（同一作品多平台版本只出一条建议）
    const seen = new Set<string>()
    const out: any[] = []
    for (const row of rows) {
      const r = row.get({ plain: true }) as any
      if (seen.has(String(r.title).trim())) continue
      seen.add(String(r.title).trim())
      out.push({
        id: r.id,
        title: r.title,
        platform: r.platform,
        linkStatus: Number(r.linkStatus),
        year: r.tmdbMeta?.year ?? null,
        posterPath: r.tmdbMeta?.posterPath ?? null
      })
    }
    return out
  }

  /** JSON 投影安全解析：mysql2 对 JSON_EXTRACT/JSON_OBJECT 函数结果可能回字符串（与 JSON 列自动 parse 不同） */
  private parseJsonValue<T = unknown>(v: unknown): T | null {
    if (v == null) return null
    if (typeof v === 'object') return v as T
    if (typeof v === 'string') {
      try {
        return JSON.parse(v) as T
      } catch {
        return null
      }
    }
    return null
  }

  /** 归属键归一：tmdbId → 正整数字符串（非法返回 null） */
  private workKeyOf(tmdbId: unknown): string | null {
    const id = Math.floor(Number(tmdbId))
    return Number.isFinite(id) && id > 0 ? String(id) : null
  }

  /**
   * R3 作品聚合列表（公开）：按作品归属分组取代表行（活链 > 高浏览 > 稳定 id）。
   * 读口径（5.6 迁移 + P5-8.8 收尾）：三级模型（share_film_map + share_film），legacy JSON 灰度逃生口已下线。
   * 部署顺序⚠️：远程库三表为空，须先同步 DDL + 影子迁移再部署本口径，否则作品页为空。
   */
  async listWorks(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; country?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    return this.listWorksViaMap(query)
  }

  /** 解析标签/genre 公共入参（两种口径共用），返回规范化筛选；empty 非 null 表示标签筛出空集直接返回 */
  private async resolveWorksFilters(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; country?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }): Promise<{
    empty: { records: never[]; total: number; current: number; size: number; pages: number } | null
    taggedIds: string[] | undefined
    current: number
    size: number
    genre: string | undefined
  }> {
    const current = Math.max(1, Number(query.current) || 1)
    const size = Math.min(50, Math.max(1, Number(query.size)) || 20)
    // 标签 AND 筛选：资源需同时拥有全部给定标签（预解析为 id 集合传给仓储 SQL）
    let taggedIds: string[] | undefined
    if (query.tagIds?.length) {
      const resolved = await shareTagService.findShareIdsByAllTags(query.tagIds)
      if (!resolved?.length) {
        return { empty: { records: [], total: 0, current, size, pages: 0 }, taggedIds: undefined, current, size, genre: undefined }
      }
      taggedIds = resolved
    }
    // genre 白名单校验与列表口径一致，通过才下推 SQL
    const genre = query.genre?.trim()
    return {
      empty: null,
      taggedIds,
      current,
      size,
      genre: genre && (TMDB_GENRE_WHITELIST as readonly string[]).includes(genre) ? genre : undefined
    }
  }

  /** 组内代表行比较器（两种口径共用）：活链 > 高浏览 > 稳定 id */
  private workRepComparator(a: any, b: any) {
    const aValid = Number(a.linkStatus) === 1 ? 1 : 0
    const bValid = Number(b.linkStatus) === 1 ? 1 : 0
    if (aValid !== bValid) return bValid - aValid
    if (Number(a.viewCount) !== Number(b.viewCount)) return Number(b.viewCount) - Number(a.viewCount)
    return String(a.id) < String(b.id) ? -1 : 1
  }

  /**
   * 三级模型口径（5.6 读迁移默认）：归属 = share_film_map × share_film 的影片 tmdbId 集合，
   * 卡片元数据取该作品影片行（季 0 优先），不再读 tmdbMeta / aiReviewResult.works。
   * 多作品合集资源同时出现在它映射到的每部作品分组下（与 legacy 语义一致）。
   */
  private async listWorksViaMap(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; country?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const { empty, taggedIds, current, size, genre } = await this.resolveWorksFilters(query)
    if (empty) return empty
    const country = query.country?.trim().toUpperCase() || undefined
    // rating（评分最高）是组级排序：按作品影片行 voteAverage 在内存排（评分在 share_film，share 表无此列），
    // 因此 rating 走全量路径；hot/createdAt 仍走分页快路径
    const order: 'hot' | 'createdAt' | 'rating' =
      query.sort === 'createdAt' ? 'createdAt' : query.sort === 'rating' ? 'rating' : 'hot'

    // 快路径（2026-09-19 实测优化）：无组级筛选时 schema 两段查询——share 分页主查询锁定当页资源
    // + map/film 关联批查（远程 97ms→150ms 级），总数轻量计数；带 genre/year/keyword 走全量路径（组级语义需看全组影片）。
    const kw = query.keyword?.trim().toLowerCase()
    const yearFrom = Math.floor(Number(query.yearFrom))
    const yearTo = Math.floor(Number(query.yearTo))
    const hasYear = (Number.isFinite(yearFrom) && yearFrom > 1900) || (Number.isFinite(yearTo) && yearTo > 1900)
    const fast = !genre && !country && !hasYear && !kw && order !== 'rating'

    if (fast) {
      const [shareRows, total] = await Promise.all([
        this.shareRepo.findWorkShareRows({ platform: query.platform, ids: taggedIds }, order, size, (current - 1) * size),
        this.shareRepo.countWorkGroups({ platform: query.platform, ids: taggedIds })
      ])
      const shareIds = shareRows.map((r) => String(r.id))
      const films = await this.shareRepo.findWorkFilmsByShares(shareIds)
      // 当页资源走同一套聚合逻辑：按资源聚合影片 → 按 tmdbId 分组 → 卡片
      const grouped = this.aggregateWorkRows(this.buildWorkInputRows(shareRows, films))
      return {
        records: grouped.list.map(({ rep, group, key, versionCount }) =>
          this.pluckWorkCard(rep, versionCount, {
            workMeta: group.meta ? { ...group.meta, tmdbId: Number(key) || group.meta.tmdbId } : null,
            coveredSeasons: [...group.seasons],
            totalSize: sumTotalSize(group.members)
          })
        ),
        total,
        current,
        size,
        pages: Math.ceil(total / size)
      }
    }

    // 全量路径（组级筛选 / rating 排序）：share 全量行 + 关联影片 → 内存分组 → 组级筛选 → 排序分页
    const shareRows = await this.shareRepo.findWorkShareRows({ platform: query.platform, ids: taggedIds }, order === 'rating' ? 'hot' : order)
    const films = await this.shareRepo.findWorkFilmsByShares(shareRows.map((r) => String(r.id)))
    const grouped = this.aggregateWorkRows(this.buildWorkInputRows(shareRows, films))

    // 作品维度筛选在分组后判定（组级语义）：作品的任一影片命中类型/年代/关键词才算命中。
    // 不下推 SQL 的原因：多作品合集资源会被任一影片的 EXISTS 拉进不相干分组（动作 296 虚高到 625 实测）。
    const groupList = grouped.list.filter(({ group }) => this.workGroupHit(group, genre, country, yearFrom, yearTo, kw))
    // 组间排序：rating=组作品评分（无评分垫底）/ 热度 / 收录时间
    groupList.sort((a, b) => {
      if (order === 'rating') {
        const av = a.group.meta?.voteAverage ?? -1
        const bv = b.group.meta?.voteAverage ?? -1
        return bv - av || (String(a.rep.id) < String(b.rep.id) ? -1 : 1)
      }
      if (order === 'createdAt') {
        return new Date(b.rep.createdAt).getTime() - new Date(a.rep.createdAt).getTime() || (String(a.rep.id) < String(b.rep.id) ? -1 : 1)
      }
      return Number(b.rep.viewCount) - Number(a.rep.viewCount) || (String(a.rep.id) < String(b.rep.id) ? -1 : 1)
    })

    const total = groupList.length
    const page = groupList.slice((current - 1) * size, (current - 1) * size + size)

    return {
      records: page.map(({ key, rep, group, versionCount }) =>
        this.pluckWorkCard(rep, versionCount, {
          workMeta: group.meta ? { ...group.meta, tmdbId: Number(key) || group.meta.tmdbId } : null,
          coveredSeasons: [...group.seasons],
          totalSize: sumTotalSize(group.members)
        })
      ),
      total,
      current,
      size,
      pages: Math.ceil(total / size)
    }
  }

  /** 资源行 + 影片关联行 → 聚合输入行（share 行携带 films 平行数组，兼容旧聚合逻辑的输入形态） */
  private buildWorkInputRows(
    shareRows: Array<Record<string, any>>,
    films: Array<{ shareId: string; tmdbId: number; seasonNumber: number; title: string; originalTitle: string | null; genres: string[] | null; originCountries: string[] | null; posterPath: string | null; year: number | null; voteAverage: number | null }>
  ): Array<Record<string, any>> {
    const filmsByShare = new Map<string, typeof films>()
    for (const f of films) {
      const arr = filmsByShare.get(f.shareId) ?? []
      arr.push(f)
      filmsByShare.set(f.shareId, arr)
    }
    const rows: Array<Record<string, any>> = []
    for (const s of shareRows) {
      const list = filmsByShare.get(String(s.id))
      if (!list || list.length === 0) {
        // 无映射影片的资源单行（films 空聚合兜底）
        rows.push({ ...s, filmTmdbId: null, filmSeason: null, filmTitle: null, filmOriginalTitle: null, filmGenres: null, filmCountries: null, filmPoster: null, filmYear: null, filmVote: null })
        continue
      }
      for (const f of list) {
        rows.push({
          ...s,
          filmTmdbId: f.tmdbId,
          filmSeason: f.seasonNumber,
          filmTitle: f.title,
          filmOriginalTitle: f.originalTitle,
          filmGenres: f.genres,
          filmCountries: f.originCountries ?? null,
          filmPoster: f.posterPath,
          filmYear: f.year,
          filmVote: f.voteAverage
        })
      }
    }
    return rows
  }

  /**
   * 平行行 → 按资源聚合影片 → 按 tmdbId 分组（快路径与全量路径共用）。
   * 组元数据取「全组范围内的季 0 整剧行」——首个成员可能只含某季影片（如只有第 2 季），
   * 必须让位给后续成员带来的季 0 行，否则卡片标题/年份会被季行顶替（parity 实测踩坑）。
   */
  private aggregateWorkRows(rows: Array<Record<string, any>>): {
    list: Array<{ key: string; rep: any; group: { members: any[]; seasons: Set<number>; films: any[]; meta: any }; versionCount: number }>
  } {
    interface WorkFilm { tmdbId: number; season: number; title: string; originalTitle: string | null; genres: string[]; countries: string[]; poster: string | null; year: number | null; vote: number | null }
    interface ShareRow { id: string; title: string; platform: string; extractCode: string | null; linkStatus: number; linkCheckedAt: Date | null; viewCount: number; createdAt: Date; fileCountPath: number | null; totalSizePath: number | null; films: WorkFilm[] }
    const byShare = new Map<string, ShareRow>()
    for (const r of rows) {
      let s = byShare.get(r.id)
      if (!s) {
        s = { id: r.id, title: r.title, platform: r.platform, extractCode: r.extractCode, linkStatus: r.linkStatus, linkCheckedAt: r.linkCheckedAt, viewCount: r.viewCount, createdAt: r.createdAt, fileCountPath: r.fileCountPath, totalSizePath: r.totalSizePath, films: [] }
        byShare.set(r.id, s)
      }
      const tid = Math.floor(Number(r.filmTmdbId))
      if (Number.isFinite(tid) && tid > 0) {
        let genres: string[] = []
        if (Array.isArray(r.filmGenres)) genres = r.filmGenres.map(String)
        else if (typeof r.filmGenres === 'string') { try { genres = JSON.parse(r.filmGenres) ?? [] } catch { genres = [] } }
        let countries: string[] = []
        if (Array.isArray(r.filmCountries)) countries = r.filmCountries.map(String)
        else if (typeof r.filmCountries === 'string') { try { countries = JSON.parse(r.filmCountries) ?? [] } catch { countries = [] } }
        s.films.push({
          tmdbId: tid, season: Math.floor(Number(r.filmSeason)) || 0,
          title: r.filmTitle, originalTitle: r.filmOriginalTitle ?? null, genres, countries,
          poster: r.filmPoster, year: r.filmYear, vote: r.filmVote
        })
      }
    }

    interface WorkGroup { members: ShareRow[]; seasons: Set<number>; films: WorkFilm[]; meta: { tmdbId: number; title: string; posterPath: string | null; year: number | null; voteAverage: number | null; season: number } | null }
    const groups = new Map<string, WorkGroup>()
    const put = (key: string, share: ShareRow, films: WorkFilm[]) => {
      const g = groups.get(key) ?? { members: [], seasons: new Set<number>(), films: [], meta: null }
      g.members.push(share)
      g.films.push(...films)
      for (const f of films) if (f.season >= 1) g.seasons.add(f.season)
      if (films.length > 0) {
        const whole = films.find((f) => f.season === 0) ?? films[0]
        if (!g.meta || (g.meta.season !== 0 && whole.season === 0)) {
          g.meta = { tmdbId: whole.tmdbId, title: whole.title, posterPath: whole.poster || null, year: whole.year || null, voteAverage: whole.vote, season: whole.season }
        }
      }
      groups.set(key, g)
    }
    for (const s of byShare.values()) {
      const keys = new Map<string, WorkFilm[]>()
      for (const f of s.films) {
        const arr = keys.get(String(f.tmdbId)) ?? []
        arr.push(f)
        keys.set(String(f.tmdbId), arr)
      }
      if (keys.size > 0) {
        for (const [key, films] of keys) put(key, s, films)
      } else {
        put(`id-${s.id}`, s, [])
      }
    }

    const list = [...groups.entries()].map(([key, g]) => ({
      key,
      rep: [...g.members].sort(this.workRepComparator)[0],
      group: g as any,
      versionCount: g.members.length
    }))
    return { list }
  }

  /** 组级筛选判定（作品任一影片命中类型/年代/关键词；成员标题也参与关键词命中） */
  private workGroupHit(
    g: { members: any[]; films: any[] },
    genre: string | undefined,
    country: string | undefined,
    yearFrom: number,
    yearTo: number,
    kw: string | undefined
  ): boolean {
    const hasYear = (Number.isFinite(yearFrom) && yearFrom > 1900) || (Number.isFinite(yearTo) && yearTo > 1900)
    if (!genre && !country && !hasYear && !kw) return true
    const genreHit = !genre || g.films.some((f) => f.genres.includes(genre!))
    const countryHit = !country || g.films.some((f) => Array.isArray(f.countries) && f.countries.includes(country!))
    const yearHit = !hasYear || g.films.some((f) => Number.isFinite(f.year) && Number(f.year) > 1900
      && (!Number.isFinite(yearFrom) || !yearFrom || yearFrom <= 1900 || Number(f.year) >= yearFrom)
      && (!Number.isFinite(yearTo) || !yearTo || yearTo <= 1900 || Number(f.year) <= yearTo))
    const kwHit = !kw || g.films.some((f) => (f.title || '').toLowerCase().includes(kw!) || (f.originalTitle || '').toLowerCase().includes(kw!))
      || g.members.some((m) => (m.title || '').toLowerCase().includes(kw!))
    return genreHit && countryHit && yearHit && kwHit
  }

  /** R3 作品卡片字段裁剪（workMeta=组命中的作品元数据；coveredSeasons=全组对该作品的季覆盖） */
  private pluckWorkCard(r: any, versionCount = 1, opts: { workMeta?: any | null; coveredSeasons?: number[]; totalSize?: number | null } = {}) {
    const meta = opts.workMeta ?? r.tmdbMetaCard ?? null
    return {
      id: r.id,
      title: meta?.title || r.title,
      platform: r.platform,
      hasExtractCode: !!r.extractCode,
      linkStatus: Number(r.linkStatus),
      viewCount: Number(r.viewCount || 0),
      createdAt: r.createdAt,
      tmdbId: meta?.tmdbId ?? null,
      year: meta?.year ?? null,
      posterPath: meta?.posterPath ?? null,
      // TMDB 评分存于 voteAverage（历史代码误读 rating 恒 null，2026-09-15 修正）
      rating: numOrNull(meta?.voteAverage),
      fileCount: r.fileCountPath ?? null,
      /** 0922 T2.1：全组版本体积之和（fileTree.totalSize 投影求和；无树资源为 null） */
      totalSize: opts.totalSize ?? null,
      versionCount: Number(versionCount || 1),
      /** 全组资源对该作品的季覆盖（多季合集：如 [1,2,3,4,5]；空=整部/非剧集） */
      coveredSeasons: [...(opts.coveredSeasons ?? [])].sort((a, b) => a - b)
    }
  }

  /**
   * R3 作品版本列表（公开）：同一作品的全部资源，活链优先。
   * 读口径（5.6 迁移 + P5-8.8 收尾）：三级模型（归属与头元数据/季覆盖全走 film/map），
   * legacy JSON 灰度逃生口已下线。一个资源含该作品多季时整体入列。
   */
  async workVersions(tmdbId: string) {
    const id = Math.floor(Number(tmdbId))
    if (!Number.isFinite(id) || id <= 0) throw new BusinessError('tmdbId 非法', 400)
    return this.workVersionsViaMap(id)
  }

  /** 三级模型口径：归属走 share_film_map，头元数据取作品影片行（季 0 优先），季覆盖走 film.seasonNumber */
  private async workVersionsViaMap(id: number) {
    const rows = await this.shareRepo.findWorkVersionRowsViaMap(id)
    const members = rows.map((r) => r.get({ plain: true }) as any)
    // 活链优先（viewCount 已序，仅按健康度稳定重排）
    members.sort((a, b) => (Number(b.linkStatus) === 1 ? 1 : 0) - (Number(a.linkStatus) === 1 ? 1 : 0))

    // 作品头信息：整剧/电影行（季 0）优先；该作品无影片行时版本列表本就为空
    const films = await this.shareRepo.findWorkFilms(id)
    const head = films.find((f) => Number(f.seasonNumber) === 0) ?? films[0] ?? null
    // 逐资源季覆盖：map 边指向该 tmdbId 各季影片的 seasonNumber（≥1）
    const coverage = await this.shareRepo.findWorkSeasonCoverage(id, members.map((m) => String(m.id)))
    const seasonsByShare = new Map<string, number[]>()
    for (const c of coverage) {
      const sn = Math.floor(Number(c.seasonNumber))
      if (!Number.isFinite(sn) || sn < 1) continue
      const arr = seasonsByShare.get(String(c.shareId)) ?? []
      arr.push(sn)
      seasonsByShare.set(String(c.shareId), arr)
    }

    return {
      tmdbId: id,
      // 季行兜底作头时剥掉「第 N 季」尾巴（与 legacy works 兜底口径一致）
      tmdbTitle: head ? String(head.title || '').replace(/\s*第\s*[0-9一二三四五六七八九十百]+\s*季\s*$/, '').trim() || null : null,
      year: head?.year ?? null,
      posterPath: head?.posterPath ?? null,
      rating: numOrNull(head?.voteAverage),
      versions: members.map((plain) => ({
        id: plain.id,
        title: plain.title,
        platform: plain.platform,
        // 版本卡复用 ResourceCard：同作品同图（影片行海报）
        posterPath: head?.posterPath ?? null,
        hasExtractCode: !!plain.extractCode,
        linkStatus: Number(plain.linkStatus),
        linkCheckedAt: plain.linkCheckedAt,
        viewCount: Number(plain.viewCount || 0),
        fileCount: plain.fileCountPath ?? null,
        /** 0922 T2.1：版本卡常显资源大小（fileTree.totalSize 投影） */
        totalSize: numOrNull(plain.totalSizePath),
        createdAt: plain.createdAt,
        /** TG 来源徽章（ResourceCard 消费） */
        source: plain.source ?? null,
        /** 该资源覆盖此作品的季（多季合集：[1,2,3]；空=整部/电影/未识别季） */
        coveredSeasons: (seasonsByShare.get(String(plain.id)) ?? []).sort((a, b) => a - b)
      }))
    }
  }

  // ========== item 化读路径（.docs/09-22 资源item化模型重构 步骤5；0923-item-normalize 规范化） ==========
  //
  // 数据源 = share_item（0923 规范化后为全站唯一条目实体，groupKey 唯一）+ share_item_map 关联边表，
  // 「资源包含哪些条目」由边表承载。首页 = 条目表直分页（total 精确）+ 当页批查成员资源拼卡，
  // 条目版本页 = 按 id/groupKey 查条目行 + 边表成员。无 item 的公开资源退回资源自身一组（id- 兜底键）。

  /** 组内代表资源比较器（与 workRepComparator 同口径）：活链 > 高浏览 > 稳定 id */
  private itemRepComparator(a: any, b: any) {
    const aValid = Number(a.linkStatus) === 1 ? 1 : 0
    const bValid = Number(b.linkStatus) === 1 ? 1 : 0
    if (aValid !== bValid) return bValid - aValid
    if (Number(a.viewCount) !== Number(b.viewCount)) return Number(b.viewCount) - Number(a.viewCount)
    return String(a.id) < String(b.id) ? -1 : 1
  }

  /**
   * 热度求和（条目表无 viewCount 列）：候选条目 ids → 边表批查（含隐藏边，status=1 自行过滤）
   * → 公开口径 share 行批查（id+viewCount 投影）→ itemId → sum(viewCount)。
   * 非公开成员边不计热度——与卡片 viewCount=公开成员之和保持同口径。
   */
  /**
   * 影片卡代表条目（卡面质量优先）：有海报/评分的季条目优先，其次任意一条。
   * 0924 首页聚合粒度=影片（同部影片多季条目合一卡），条目实体本身仍按季粒度保留。
   */
  private pickWorkMeta(items: any[]): any {
    const scored = items.map((it) => {
      let score = 0
      if (it.posterPath) score += 4
      if (it.externalId) score += 2
      if (it.matchStatus === 'matched' || it.matchStatus === 'verified') score += 1
      if (it.overview) score += 1
      return { it, score }
    })
    scored.sort((a, b) => b.score - a.score)
    return scored[0]?.it ?? null
  }

  /**
   * 影片详情页成员资源排序键：「内容文件大小之和」（0924 用户需求）。
   * 三级兜底：①磁力/电驴链接自带文件大小（ed2k 第 4 段 / magnet xl= 参数）；
   * ②网盘资源按该影片 evidence 路径在文件树内汇总的体积（资源总大小≠影片体积，合集资源会虚高）；
   * ③兜底资源总大小 totalSizePath；全无则 0（排序垫底）。
   */
  private computeContentSize(plain: Record<string, any>, evidencePaths: string[]): number {
    const url = String(plain.url || '')
    if (url.startsWith('ed2k://')) {
      const parts = url.split('|')
      const size = Number(parts[3])
      if (Number.isFinite(size) && size > 0) return size
    } else if (url.startsWith('magnet:')) {
      const m = url.match(/[?&]xl=(\d+)/)
      if (m) return Number(m[1])
    }
    // 网盘资源：evidence 路径在文件树内的体积和（路径不区分大小写匹配；命中目录取子树聚合）
    const fileTree = plain.fileTree && typeof plain.fileTree === 'object' ? (plain.fileTree as any) : null
    if (fileTree?.tree && evidencePaths.length) {
      const wanted = new Set(evidencePaths.map((p) => String(p).toLowerCase()))
      const aggregate = (node: any): number => {
        let sum = 0
        for (const child of node.children ?? []) {
          sum += child.type === 'dir' ? aggregate(child) : Number(child.size) || 0
        }
        return sum
      }
      let hit = 0
      const walk = (node: any, prefix: string): void => {
        for (const child of node.children ?? []) {
          const path = prefix ? `${prefix}/${child.name}` : String(child.name)
          if (wanted.has(path.toLowerCase())) {
            hit += child.type === 'dir' ? aggregate(child) : Number(child.size) || 0
            continue
          }
          if (child.type === 'dir') walk(child, path)
        }
      }
      walk(fileTree.tree, '')
      if (hit > 0) return hit
    }
    return Number(plain.totalSizePath) || 0
  }

  /**
   * 影片详情页成员资源行 → 版本卡（0924 用户需求：不再下钻，卡即终点）：
   * 按「内容文件大小之和」降序；coveredSeasons=该资源覆盖的季集合（tv）；payload 带
   * url/extractCode 供前端直接外跳网盘链接。全组无公开成员 → 404。
   * forAdmin=true（0925 管理员口径版本网格）：放宽公开口径（下架/无树资源可见），
   * 版本行带 status，排序在线优先（C 端全为在线行，行为不变）。
   */
  private async buildWorkVersions(memberItems: any[], repItem: any, forAdmin = false) {
    const edges = (await shareItemService.listEdgesByItemIds(memberItems.map((it) => String(it.id)))).filter(
      (e: any) => Number(e.status) === 0
    )
    const shareIds = [...new Set(edges.map((e: any) => String(e.shareId)))]
    const rows = shareIds.length
      ? await this.shareRepo.findWorkMemberRows(shareIds, forAdmin ? { publicScope: false } : undefined)
      : []
    if (!rows.length) throw new BusinessError('作品不存在或暂无资源', 404)
    const rowById = new Map<string, Record<string, any>>(rows.map((r) => [String(r.id), r]))
    // 每个成员资源：覆盖季集合 + 影片证据路径（evidence 路径跨该资源的全部成员条目边合并）
    const seasonsByShare = new Map<string, Set<number>>()
    const evidenceByShare = new Map<string, string[]>()
    for (const e of edges) {
      const shareId = String(e.shareId)
      if (!rowById.has(shareId)) continue
      const item = memberItems.find((it) => String(it.id) === String(e.itemId))
      if (item && item.kind === 'tv' && Number(item.seasonNumber) > 0) {
        const set = seasonsByShare.get(shareId) ?? new Set<number>()
        set.add(Number(item.seasonNumber))
        seasonsByShare.set(shareId, set)
      }
      const paths: string[] = e.evidence?.paths ?? []
      if (paths.length) {
        const merged = evidenceByShare.get(shareId) ?? []
        evidenceByShare.set(shareId, [...merged, ...paths])
      }
    }
    const versions = rows
      .map((plain) => {
        const shareId = String(plain.id)
        const contentSize = this.computeContentSize(plain, evidenceByShare.get(shareId) ?? [])
        return {
          id: shareId,
          // 版本卡标题与头部影片名一致（0925 用户反馈）：资源自有标题在下方「资源详情」面板展示
          title: repItem?.title ?? plain.title,
          platform: plain.platform,
          // 版本卡复用 ResourceCard：同影片同图（代表条目海报）
          posterPath: repItem?.posterPath ?? null,
          hasExtractCode: !!plain.extractCode,
          linkStatus: Number(plain.linkStatus),
          linkCheckedAt: plain.linkCheckedAt,
          viewCount: Number(plain.viewCount || 0),
          fileCount: plain.fileCountPath ?? null,
          // totalSize 语义 = 该影片在此资源内的内容体积（排序与展示同口径）
          totalSize: contentSize > 0 ? contentSize : null,
          createdAt: plain.createdAt,
          /** TG 来源徽章（ResourceCard 消费） */
          source: plain.source ?? null,
          // 资源状态（C 端恒 0；管理端口径含下架行，前端据此刻「已下架」徽章）
          status: Number(plain.status ?? 0),
          coveredSeasons: [...(seasonsByShare.get(shareId) ?? [])].sort((a, b) => a - b),
          url: String(plain.url || ''),
          extractCode: plain.extractCode || null
        }
      })
      .sort(
        (a, b) =>
          Number(a.status) - Number(b.status) ||
          (b.totalSize ?? 0) - (a.totalSize ?? 0) ||
          this.itemRepComparator(a, b)
      )
    return versions
  }

  /**
   * 影片卡拼装（0924 首页聚合粒度=影片）：同部影片全部季条目合一卡——
   * 卡面取代表条目（pickWorkMeta），versionCount/viewCount/totalSize 取全部季成员资源并集之和，
   * 季条目证据细节保留在条目详情（卡片 groupKey=影片键，点进即影片详情页）。
   */
  private async buildWorkCards(works: Array<{ workKey: string; items: any[]; rep: any; members: Array<Record<string, any>> }>): Promise<Array<Record<string, any>>> {
    if (!works.length) return []
    const cards: Array<Record<string, any>> = []
    for (const w of works) {
      const members = w.members
      if (!members.length) continue
      const rep = [...members].sort((a, b) => this.itemRepComparator(a, b))[0]
      const latestCreatedAt = w.items.reduce(
        (acc, it) => (new Date(it.createdAt).getTime() > new Date(acc).getTime() ? it.createdAt : acc),
        w.items[0]?.createdAt ?? w.rep.createdAt
      )
      cards.push({
        id: w.rep.id,
        groupKey: w.workKey,
        title: w.rep.title,
        kind: w.rep.kind,
        // 影片卡不带季角标（多季合一），前端按 0 走年份展示
        seasonNumber: 0,
        externalSource: w.rep.externalSource && w.rep.externalSource !== 'none' ? w.rep.externalSource : null,
        externalId: w.rep.externalId || null,
        platform: rep.platform,
        // 成员平台去重（2026-10-24 作品卡 hover 平台 icon 组数据源）
        platforms: [...new Set(members.map((m) => String(m.platform)).filter(Boolean))],
        hasExtractCode: !!rep.extractCode,
        linkStatus: Number(rep.linkStatus),
        viewCount: members.reduce((sum, m) => sum + (Number(m.viewCount) || 0), 0),
        createdAt: latestCreatedAt,
        year: w.rep.year ?? null,
        posterPath: w.rep.posterPath ?? null,
        rating: numOrNull(w.rep.voteAverage),
        fileCount: (rep.fileCountPath as number | null) ?? null,
        totalSize: sumTotalSize(members),
        versionCount: members.length
      })
    }
    return cards
  }

  /**
   * 当页条目 → 卡片（当页约 20 条，批查边与资源行不 N+1）：
   * 边过滤 status=0 后 ∩ 公开口径资源行（findWorkShareRows，活链投影含 fileCountPath/totalSizePath），
   * 成员资源按 itemRepComparator 排序取代表 rep；viewCount/totalSize 取成员之和，versionCount=成员数。
   * 条目可能只剩非公开成员边（资源后下架/软删）：无成员不成卡（total 对此类条目短暂虚高，可接受）
   */
  private async buildItemCards(items: any[]): Promise<Array<Record<string, any>>> {
    if (!items.length) return []
    const edges = (await shareItemService.listEdgesByItemIds(items.map((it) => String(it.id)))).filter(
      (e: any) => Number(e.status) === 0
    )
    const shareIds = [...new Set(edges.map((e: any) => String(e.shareId)))]
    const shareRows = shareIds.length ? await this.shareRepo.findWorkShareRows({ ids: shareIds }) : []
    const shareById = new Map<string, Record<string, any>>(shareRows.map((r) => [String(r.id), r]))
    const membersByItem = new Map<string, Array<Record<string, any>>>()
    for (const e of edges) {
      const share = shareById.get(String(e.shareId))
      if (!share) continue
      const arr = membersByItem.get(String(e.itemId)) ?? []
      arr.push(share)
      membersByItem.set(String(e.itemId), arr)
    }
    const cards: Array<Record<string, any>> = []
    for (const item of items) {
      const members = membersByItem.get(String(item.id))
      if (!members?.length) continue
      const rep = [...members].sort((a, b) => this.itemRepComparator(a, b))[0]
      const viewCount = members.reduce((sum, m) => sum + (Number(m.viewCount) || 0), 0)
      cards.push({
        id: item.id,
        groupKey: item.groupKey,
        title: item.title,
        kind: item.kind,
        seasonNumber: Number(item.seasonNumber) > 0 ? Number(item.seasonNumber) : 0,
        externalSource: item.externalSource && item.externalSource !== 'none' ? item.externalSource : null,
        externalId: item.externalId || null,
        platform: rep.platform,
        hasExtractCode: !!rep.extractCode,
        linkStatus: Number(rep.linkStatus),
        viewCount,
        // 卡时间=条目收录时间（卡=条目后与旧「代表资源时间」语义不同）
        createdAt: item.createdAt,
        year: item.year ?? null,
        posterPath: item.posterPath ?? null,
        rating: numOrNull(item.voteAverage),
        fileCount: (rep.fileCountPath as number | null) ?? null,
        // 0922 T2.1 口径延续：全组版本体积之和（无树成员计 0；全组无树为 null）
        totalSize: sumTotalSize(members),
        versionCount: members.length
      })
    }
    return cards
  }

  /**
   * R3-item 首页列表（公开）。0924 用户需求：首页聚合粒度=影片（同部影片多季条目合一卡）。
   * 2026-10-04 极致优化：重聚合（条目全扫+分组+热度）抽到 buildWorksAggregate 走 SWR 缓存
   * （实测单次 5.4s，三趟跨网大往返；landing 同款 stale-while-revalidate），本方法只剩
   * 内存筛选（kw/genre/年份/平台标签交集）+ 排序 + 切片 + 当页拼卡——热态毫秒级。
   * total=筛选后影片数（精确）。kw 搜条目 title/originalTitle（内存 contains）；
   * platform/tagIds 仍走 share 维度降维后按成员条目交集过滤。
   */
  async listItems(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; country?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const { empty, taggedIds, current, size, genre } = await this.resolveWorksFilters(query)
    if (empty) return empty
    const country = query.country?.trim().toUpperCase() || undefined
    const order: 'hot' | 'createdAt' | 'rating' =
      query.sort === 'createdAt' ? 'createdAt' : query.sort === 'rating' ? 'rating' : 'hot'
    const kw = query.keyword?.trim().toLowerCase() || undefined
    const yearFrom = Math.floor(Number(query.yearFrom))
    const yearTo = Math.floor(Number(query.yearTo))
    const hasYearFrom = Number.isFinite(yearFrom) && yearFrom > 1900
    const hasYearTo = Number.isFinite(yearTo) && yearTo > 1900

    // share 维度过滤降维：公开口径 share ids → 正常边 → 去重 itemIds 集合（任一环为空即空页）
    let itemIdsConstraint: Set<string> | undefined
    if (query.platform || taggedIds?.length) {
      const shareRows = (await (seq.models.Share as any).findAll({
        where: this.shareRepo.buildPublicScopeWhere({
          ...(query.platform ? { platform: query.platform } : {}),
          ...(taggedIds?.length ? { id: { [Op.in]: taggedIds } } : {})
        }),
        attributes: ['id'],
        raw: true
      })) as any[]
      if (!shareRows.length) return { records: [], total: 0, current, size, pages: 0 }
      const edgeRows = (await ShareItemMap.findAll({
        where: { shareId: { [Op.in]: shareRows.map((r: any) => String(r.id)) }, status: 0 },
        attributes: ['itemId'],
        raw: true
      })) as any[]
      const itemIds = new Set(edgeRows.map((r: any) => String(r.itemId)))
      if (!itemIds.size) return { records: [], total: 0, current, size, pages: 0 }
      itemIdsConstraint = itemIds
    }

    const allWorks = await this.getWorksAggregate()

    // 内存筛选：平台/标签（成员条目交集）、genre（任一成员命中）、kw（条目 title/originalTitle contains）、年份（卡面 rep 年）
    const works = allWorks.filter((w) => {
      if (itemIdsConstraint && !w.items.some((it) => itemIdsConstraint!.has(String(it.id)))) return false
      if (genre && !w.items.some((it) => toGenreArray(it.genres).includes(genre!))) return false
      // 国家筛选：成员条目 originCountries（ISO 3166-1 码）任一命中
      if (country && !w.items.some((it) => toGenreArray(it.originCountries).includes(country!))) return false
      if (kw && !w.items.some((it) => String(it.title).toLowerCase().includes(kw) || String(it.originalTitle ?? '').toLowerCase().includes(kw))) return false
      const repYear = Number(w.rep.year)
      if ((hasYearFrom && (!Number.isFinite(repYear) || repYear < yearFrom)) || (hasYearTo && (!Number.isFinite(repYear) || repYear > yearTo))) return false
      return true
    })

    // 排序：rating=卡面评分（无分垫底）/ createdAt=成员最新收录 / hot=成员热度求和；并列按 workKey 稳定序
    works.sort((a, b) => {
      if (order === 'rating') {
        const av = a.rep.voteAverage == null ? -1 : Number(a.rep.voteAverage)
        const bv = b.rep.voteAverage == null ? -1 : Number(b.rep.voteAverage)
        return bv - av || (a.workKey < b.workKey ? -1 : 1)
      }
      if (order === 'createdAt') {
        return new Date(b.latestCreatedAt ?? 0).getTime() - new Date(a.latestCreatedAt ?? 0).getTime() || (a.workKey < b.workKey ? -1 : 1)
      }
      return b.hot - a.hot || (a.workKey < b.workKey ? -1 : 1)
    })

    const total = works.length
    const records = await this.buildWorkCards(works.slice((current - 1) * size, (current - 1) * size + size))
    return { records, total, current, size, pages: Math.ceil(total / size) }
  }

  /**
   * 首页影片聚合缓存读取（SWR：TTL 内直返；过期触发后台重算并先返旧值；
   * 冷启动先试跨重启快照（载入即按 builtAt 视为过期，走同一过期分支「先返旧值+后台重算」），
   * 无快照则共享同一构建 Promise）
   */
  private async getWorksAggregate(): Promise<WorksAggregateRow[]> {
    if (!worksCacheState.cache && !worksCacheState.building) {
      const snapshot = await this.loadWorksSnapshot()
      if (snapshot) {
        worksCacheState.cache = { works: snapshot.works, at: snapshot.builtAt, refreshing: null }
        logInfo(`[ShareService] listItems 载入聚合快照（${snapshot.works.length} 部影片，构建于 ${new Date(snapshot.builtAt).toISOString()}），后台重算排队`)
      }
    }
    const cached = worksCacheState.cache
    if (cached) {
      if (Date.now() - cached.at >= WORKS_CACHE_TTL_MS && !cached.refreshing) {
        cached.refreshing = this.buildWorksAggregate()
          .then((works) => {
            worksCacheState.cache = { works, at: Date.now(), refreshing: null }
            logInfo('[ShareService] listItems 影片聚合缓存已刷新')
          })
          .catch((e) => {
            worksCacheState.cache!.refreshing = null
            logWarn(`[ShareService] listItems 影片聚合后台重算失败（沿用旧值）: ${(e as Error).message}`)
          })
      }
      return cached.works
    }
    // 冷启动：并发请求共享同一次构建（building 去重）
    if (!worksCacheState.building) {
      const t0 = Date.now()
      worksCacheState.building = this.buildWorksAggregate()
        .then((works) => {
          worksCacheState.cache = { works, at: Date.now(), refreshing: null }
          logInfo(`[ShareService] listItems 影片聚合冷构建完成 ${Date.now() - t0}ms（${works.length} 部影片）`)
          worksCacheState.building = null
          return works
        })
        .catch((e) => {
          worksCacheState.building = null
          throw e
        })
    }
    return worksCacheState.building
  }

  /**
   * 重聚合（SWR 缓存的构建路径，低频执行）：条目全扫（瘦列）→ workKey 去季分组 →
   * 代表条目挑选（质量优先）→ 热度汇总（边批查 + 资源 viewCount 批查）→
   * 成员资源行并轨（边批查 + findWorkShareRows 批查，含 fileCount/totalSize 的 fileTree
   * JSON_EXTRACT——每 TTL 只付一次，热路径零 DB）
   */
  private async buildWorksAggregate(): Promise<WorksAggregateRow[]> {
    const items = (await ShareItem.findAll({
      where: { status: 0 },
      attributes: [...ITEM_CARD_ATTRIBUTES, 'originalTitle', 'genres', 'originCountries'],
      raw: true
    })) as any[]

    // 去季分组：workKey = groupKey 剥末段季号
    const workMap = new Map<string, any[]>()
    for (const it of items) {
      const wk = workKeyOfGroupKey(String(it.groupKey || ''))
      if (!wk) continue
      const arr = workMap.get(wk) ?? []
      arr.push(it)
      workMap.set(wk, arr)
    }

    const allItemIds = items.map((it) => String(it.id))
    // 边只批查一次：既做成员归属，也做热度聚合（viewCount 直接取自成员资源行，省一趟资源批查）
    const allEdges = ((await shareItemService.listEdgesByItemIds(allItemIds)) as any[]).filter(
      (e) => Number(e.status) === 0
    )
    const shareIds = [...new Set(allEdges.map((e) => String(e.shareId)))]
    // 聚合构建专用瘦列变体：8k 行剔除 fileTree/tmdbMeta 大 JSON 传输（全量版实测冷构建 247s）
    const memberShareRows = shareIds.length
      ? ((await this.shareRepo.findWorkShareRowsThin(shareIds)) as Array<Record<string, any>>)
      : []
    const shareById = new Map(memberShareRows.map((r) => [String(r.id), r]))

    // 热度：条目 = 其全部公开边资源 viewCount 之和（与原 getHotByItem 口径一致）
    const hotByItem = new Map<string, number>()
    for (const e of allEdges) {
      const view = Number(shareById.get(String(e.shareId))?.viewCount)
      if (!Number.isFinite(view)) continue
      hotByItem.set(String(e.itemId), (hotByItem.get(String(e.itemId)) ?? 0) + view)
    }

    // 成员归属：边 → 条目 → workKey；按 shareId 去重
    const workKeyByItem = new Map<string, string>()
    for (const [wk, members] of workMap) for (const it of members) workKeyByItem.set(String(it.id), wk)
    const membersByWork = new Map<string, Array<Record<string, any>>>()
    for (const e of allEdges) {
      const wk = workKeyByItem.get(String(e.itemId))
      const share = shareById.get(String(e.shareId))
      if (!wk || !share) continue
      const arr = membersByWork.get(wk) ?? []
      if (!arr.some((m) => String(m.id) === String(share.id))) arr.push(share)
      membersByWork.set(wk, arr)
    }

    const works: WorksAggregateRow[] = []
    for (const [workKey, memberItems] of workMap) {
      const rep = this.pickWorkMeta(memberItems)
      if (!rep) continue
      const hot = memberItems.reduce((sum, it) => sum + (hotByItem.get(String(it.id)) ?? 0), 0)
      const latestCreatedAt = memberItems.reduce(
        (acc, it) => (new Date(it.createdAt).getTime() > new Date(acc ?? 0).getTime() ? it.createdAt : acc),
        memberItems[0]?.createdAt ?? null
      )
      works.push({ workKey, items: memberItems, rep, hot, latestCreatedAt, members: membersByWork.get(workKey) ?? [] })
    }
    // 无成员不成卡（资源全部下架/软删的影片），构建期剔除使 total 精确
    const result = works.filter((w) => w.members.length > 0)
    void this.saveWorksSnapshot(result).catch((e) => {
      logWarn(`[ShareService] listItems 聚合快照落库失败（不影响缓存）: ${(e as Error).message}`)
    })
    return result
  }

  /** 读聚合快照（形状 = WorksAggregateRow，members 为 7 字段投影；JSON 往返后日期为 ISO 字符串——
   * 消费点全部 new Date() 包裹或直通响应序列化，行为等价）。
   * null/版本不符/结构无效一律返回 null 走正常冷构建（契约整体无效走主路径，不补默认值） */
  private async loadWorksSnapshot(): Promise<{ works: WorksAggregateRow[]; builtAt: number } | null> {
    try {
      const raw = await this.worksSnapshotRepo.getJson<{ version: number; builtAt: number; payload: string } | null>(WORKS_SNAPSHOT_KEY, null)
      if (!raw || raw.version !== WORKS_SNAPSHOT_VERSION || !Number.isFinite(raw.builtAt)) return null
      const works = JSON.parse(gunzipSync(Buffer.from(raw.payload, 'base64')).toString('utf8')) as WorksAggregateRow[]
      if (!Array.isArray(works)) return null
      return { works, builtAt: raw.builtAt }
    } catch {
      return null
    }
  }

  /** 聚合快照落 cron_config（成员行按白名单投影 → gzip+base64；超限由 DB 报错走 warn，不做预判分支） */
  private async saveWorksSnapshot(works: WorksAggregateRow[]): Promise<void> {
    if (Date.now() - this.worksSnapshotSavedAt < WORKS_SNAPSHOT_MIN_INTERVAL_MS) return
    this.worksSnapshotSavedAt = Date.now()
    const lean = works.map((w) => ({
      ...w,
      members: w.members.map((m) => Object.fromEntries(WORKS_SNAPSHOT_MEMBER_FIELDS.map((f) => [f, (m as any)[f]])))
    }))
    const json = JSON.stringify(lean)
    const payload = gzipSync(Buffer.from(json, 'utf8')).toString('base64')
    logInfo(`[ShareService] listItems 聚合快照序列化完成（JSON ${(json.length / 1024 / 1024).toFixed(1)}MB / base64 ${(payload.length / 1024 / 1024).toFixed(2)}MB）`)
    // 内容不变不重写：单值 5.5MB，每 30 分钟无条件重写曾致 cron_config 17 行膨胀到 11MB、
    // 日均 250MB+ binlog churn（2026-10-12 实测）。快照只服务重启桥接，数据没变时旧值照常可用
    const current = await this.loadWorksSnapshot()
    if (current) {
      const raw = await this.worksSnapshotRepo.getJson<{ payload?: string } | null>(WORKS_SNAPSHOT_KEY, null)
      if (raw?.payload === payload) return
    }
    await this.worksSnapshotRepo.setJson(WORKS_SNAPSHOT_KEY, { version: WORKS_SNAPSHOT_VERSION, builtAt: Date.now(), payload })
    logInfo(`[ShareService] listItems 聚合快照已落库（base64 ${(payload.length / 1024 / 1024).toFixed(2)}MB，${works.length} 部影片）`)
  }

  /**
   * R3-item 条目版本列表（公开，0923 规范化条目实体版）：findItemByKey（32hex→按 id，否则按 groupKey）
   * 直查条目行，头元数据全从条目行取；边表 → 公开口径成员资源行。版本卡字段与旧实现对齐（ResourceCard 复用）。
   */
  async itemVersions(groupKey: string) {
    return this.itemVersionsByScope(groupKey, false)
  }

  /**
   * 影片版本列表·管理端口径（0925 管理员操作组配套）：与公开口径同键解析、同条目/边筛选
   * （条目隐藏与边解绑是条目管理页的策展语义，不在本接口放宽），只放宽资源行口径——
   * 下架/无树成员可见（软删仍排除），版本行带 status 供前端「已下架」徽章与操作组刷新。
   */
  async adminItemVersions(groupKey: string) {
    return this.itemVersionsByScope(groupKey, true)
  }

  /** :key 四轨（32hex 条目 id / 完整 groupKey / 影片键 workKey / id- 兜底外）→ 影片键，双探测防脏匹配 */
  private async resolveWorkKeyByKey(groupKey: string): Promise<string | null> {
    if (/^[0-9a-f]{32}$/i.test(groupKey)) {
      const item = await shareItemService.findItemById(groupKey)
      return item ? workKeyOfGroupKey(String(item.groupKey || '')) : null
    }
    // 先按完整 groupKey 查条目（含该键本身是 workKey 时查不到的分支），再按前缀探测键形态。
    // 两步探测都必须有真实条目背书：不存在的键（如 e:tmdb:999999999）剥季段后会退化成
    // e:tmdb 这种超短前缀，误匹配全库条目返回 200 脏数据（0924 自测踩中）→ 探测失败即 null
    const item = await shareItemService.findItemByKey(groupKey)
    if (item) {
      return workKeyOfGroupKey(String(item.groupKey || ''))
    }
    const escaped = groupKey.replace(/[\\%_]/g, '\\$&')
    const probeAsWorkKey = await ShareItem.findOne({
      where: { groupKey: { [Op.like]: `${escaped}:%` }, status: 0 },
      attributes: ['id'],
      raw: true
    })
    if (probeAsWorkKey) {
      // key 本身就是影片键（有子季条目背书）
      return groupKey
    }
    // 只有 ≥4 段的完整组键才允许剥季段：3 段键本身已是影片键形态，
    // 再剥会退化成 e:tmdb 这类超短前缀误匹配全库（0924 自测踩中）
    const stripped = groupKey.split(':').length >= 4 ? workKeyOfGroupKey(groupKey) : null
    if (!stripped || stripped === groupKey) return null
    const probeStripped = await ShareItem.findOne({
      where: { groupKey: { [Op.like]: `${stripped.replace(/[\\%_]/g, '\\$&')}:%` }, status: 0 },
      attributes: ['id'],
      raw: true
    })
    // 剥季段后有子季条目 → key 是完整组键，归一到影片键
    return probeStripped ? stripped : null
  }

  private async itemVersionsByScope(groupKey: string, forAdmin: boolean) {
    // 读缓存（shared/worksCache，TTL 60s + 写路径同源失效）：键用原始入参，
    // 命中时连键解析一并省掉；C 端/管理端口径不同，scope 入键
    const cacheKey = `${forAdmin ? 'admin' : 'pub'}|${groupKey}`
    const cached = getVersionsCache(cacheKey)
    if (cached) return cached.data
    // 兜底组（无 item 资源）：单资源自成一版
    if (groupKey.startsWith('id-')) {
      const shareId = groupKey.slice(3)
      const rows = forAdmin
        ? await this.shareRepo.findWorkMemberRows([shareId], { publicScope: false })
        : await this.shareRepo.findWorkShareRows({ ids: [shareId] }, 'hot')
      if (!rows.length) throw new BusinessError('作品不存在或暂无资源', 404)
      const r = rows[0]
      const meta = (r.tmdbMeta && typeof r.tmdbMeta === 'object' ? r.tmdbMeta : null) as any
      const payload = {
        groupKey,
        title: meta?.title || r.title,
        kind: meta?.mediaType || 'other',
        seasonNumber: 0,
        externalSource: Number(meta?.tmdbId) > 0 ? 'tmdb' : null,
        externalId: Number(meta?.tmdbId) > 0 ? String(meta.tmdbId) : null,
        year: meta?.year ?? null,
        posterPath: meta?.posterPath ?? null,
        rating: numOrNull(meta?.voteAverage),
        overview: meta?.overview || null,
        versions: rows.map((plain) => ({
          id: String(plain.id),
          title: meta?.title || plain.title,
          platform: plain.platform,
          posterPath: meta?.posterPath ?? null,
          hasExtractCode: !!plain.extractCode,
          linkStatus: Number(plain.linkStatus),
          linkCheckedAt: plain.linkCheckedAt,
          viewCount: Number(plain.viewCount || 0),
          fileCount: plain.fileCountPath ?? null,
          totalSize: numOrNull(plain.totalSizePath),
          createdAt: plain.createdAt,
          /** TG 来源徽章（ResourceCard 消费） */
          source: plain.source ?? null,
          status: Number(plain.status ?? 0)
        }))
      }
      setVersionsCache(cacheKey, payload)
      return payload
    }
    // 影片级解析（0924：详情页直接列「包含该影片的全部网盘资源」）：:key 四轨均归一到影片键
    const workKey = await this.resolveWorkKeyByKey(groupKey)
    if (!workKey) throw new BusinessError('作品不存在或暂无资源', 404)

    // 影片的全部季条目 → 边并集 → 成员资源行（含 url/extractCode/fileTree；管理端口径含下架行）
    const escapedWork = workKey.replace(/[\\%_]/g, '\\$&')
    const memberItems = (await ShareItem.findAll({
      where: { groupKey: { [Op.like]: `${escapedWork}:%` }, status: 0 },
      attributes: ['id', 'groupKey', 'title', 'kind', 'seasonNumber', 'externalSource', 'externalId', 'year', 'posterPath', 'voteAverage', 'overview', 'matchStatus'],
      raw: true
    })) as any[]
    if (!memberItems.length) throw new BusinessError('作品不存在或暂无资源', 404)
    const rep = this.pickWorkMeta(memberItems)
    const versions = await this.buildWorkVersions(memberItems, rep, forAdmin)

    const payload = {
      // 头字段取影片代表条目；seasonNumber=0（影片级，多季在版本卡 coveredSeasons 呈现）
      groupKey: workKey,
      title: rep?.title ?? null,
      kind: rep?.kind ?? 'other',
      seasonNumber: 0,
      externalSource: rep?.externalSource && rep.externalSource !== 'none' ? rep.externalSource : null,
      externalId: rep?.externalId || null,
      year: rep?.year ?? null,
      posterPath: rep?.posterPath ?? null,
      rating: numOrNull(rep?.voteAverage),
      overview: rep?.overview || null,
      versions
    }
    setVersionsCache(cacheKey, payload)
    return payload
  }

  /** R7 榜单（公开）：hot=全量热度；weekly=近 7 天上新按热度。ORM 实时查询（量级数百行） */
  async rank(type: 'hot' | 'weekly' = 'hot', limit = 20) {
    const rows = await this.shareRepo.findPublicScopeRows(
      type === 'weekly' ? { createdAt: { [Op.gte]: new Date(Date.now() - 7 * 86400000) } } : {},
      [['viewCount', 'DESC'], ['id', 'ASC']],
      Math.min(50, Math.max(1, limit))
    )
    return rows.map((row, i) => {
      const r = row.get({ plain: true }) as any
      return {
        rank: i + 1,
        id: r.id,
        title: r.title,
        platform: r.platform,
        viewCount: Number(r.viewCount || 0),
        createdAt: r.createdAt,
        year: r.tmdbMeta?.year ?? null,
        posterPath: r.tmdbMeta?.posterPath ?? null,
        // TMDB 评分存于 voteAverage（与 pluckWorkCard 同源修正；rating 字段不存在恒 null）
        rating: numOrNull(r.tmdbMeta?.voteAverage)
      }
    })
  }

  /** 详情（纯读，浏览计数走 reportView 显式上报；C 端口径：下架/删除资源一律不可见） */
  async detail(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    const status = (share as any).status
    if (status === SHARE_STATUS.DELETED) {
      throw new BusinessError('分享已被删除', 404)
    }
    if (status === SHARE_STATUS.OFFLINE) {
      throw new BusinessError('资源已下架', 404)
    }

    const plain = share.get({ plain: true }) as any
    plain.tags = await shareTagService.getShareTags(id)
    // C 端「包含作品」区块：资源 ↔ 作品边（多季资源逐季一条）。
    // 字段名 worksFilms 与管理端 adminDetail 对齐——前端 detail 页 worksOfShare 早已按此消费，
    // 此前 C 端接口不带该字段导致区块永不渲染
    plain.worksFilms = await this.shareRepo.findShareWorks(id)
    // item 化（.docs/09-22 步骤5）：详情内容清单新数据源（evidence.paths 多路径）；
    // 与 worksFilms 并行返回，前端 ContentList 优先消费 shareItems，切稳后旧字段下线。
    // 0923 规范化后 listShareItems 返回 plain 数组（元素无 .get，旧 map 会在运行时 TypeError）
    plain.shareItems = await shareItemService.listShareItems(id)
    return plain
  }

  /** 浏览上报（显式计数）：C 端页面（详情页/作品页）实测浏览时调用，原子 +1；口径与 detail 一致，下架/删除不可计 */
  async reportView(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    const status = (share as any).status
    if (status === SHARE_STATUS.DELETED) {
      throw new BusinessError('分享已被删除', 404)
    }
    if (status === SHARE_STATUS.OFFLINE) {
      throw new BusinessError('资源已下架', 404)
    }

    // 原子 +1（避免并发覆盖）
    await seq.transaction(async transaction => {
      await (seq.models.Share as any).increment('viewCount', {
        by: 1,
        where: { id },
        transaction
      })
    })
  }

  /** 后台设置运营状态（上架/下架互转；查找带 paranoid:false 兼容软删行恢复前操作） */
  async adminSetStatus(id: string, status: number) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    const updated = await this.shareRepo.update(id, { status } as any)
    invalidateWorksCache()
    return updated
  }

  /**
   * 后台删除（单条）：paranoid 软删写 deletedAt（非 status 状态位）。
   * C 端所有查询由 paranoid 自动滤掉软删行；管理端列表/详情带 paranoid:false 仍可见可恢复
   */
  async adminRemove(id: string) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    await (share as any).destroy()
    invalidateWorksCache()
    return { id }
  }

  /**
   * 后台批量软删（0925 用户需求梳理 P1-4：2.5 万导入数据的空壳资源原先只能单条删）。
   * 2026-10-26 批量化（全栈优化整改 A1）：原逐条 findById+destroy 在 ≤500 条时产生
   * ≈2N 次查询——对照 adminBatchHardDelete 集合运算模式改固定 2 条 SQL（筛活行 + paranoid 批量软删）。
   * 划分口径抽纯函数 partitionSoftDeletable（./batchRemove，单测直连不连 DB）；
   * 软删行可被 adminBatchRestore 恢复，语义与单条 adminRemove 一致。
   */
  async adminBatchRemove(ids: string[]) {
    if (!ids.length) return { deleted: 0, skipped: 0 }
    const targets = await Share.findAll({
      where: { id: ids, deletedAt: null },
      paranoid: false,
      attributes: ['id']
    })
    const { toDelete, skipped } = partitionSoftDeletable(
      ids,
      targets.map((t) => String((t as any).id))
    )
    if (toDelete.length) {
      await Share.destroy({ where: { id: toDelete } })
      invalidateSitemapCache()
      invalidateWorksCache()
    }
    return { deleted: toDelete.length, skipped }
  }

  /**
   * 后台批量恢复软删行（回收站找回，与批量软删/批量硬删除成对；此前只能逐条点「还原」）。
   * paranoid restore 只命中 deletedAt 非空的行（活行/不存在自然跳过），恢复后与单条
   * adminRestore 同语义复位上架；skipped = ids 中不在软删态的条数。
   */
  async adminBatchRestore(ids: string[]) {
    if (!ids.length) throw new BusinessError('未选择任何记录', 400)
    const restored = await this.shareRepo.restoreByIds(ids)
    if (restored > 0) {
      await this.shareRepo.updateWhere(
        { status: SHARE_STATUS.ONLINE },
        { id: ids, deletedAt: null }
      )
      invalidateSitemapCache()
      invalidateWorksCache()
    }
    return { restored, skipped: ids.length - restored }
  }

  /**
   * 硬删除前清理该资源的全部关联边：条目边删完后对「剩余边数=0」的条目连带硬删孤儿行
   * （与 ItemService.removeEdge 同语义，防 C 端首页出现无主垃圾条目）；标签/影片（legacy）边直接删。
   * share_report 保留（审计痕迹；查询不联表 share，悬挂引用无害）。
   */
  private async purgeShareRelations(id: string): Promise<{ orphanItems: number }> {
    const edges = await ShareItemMap.findAll({ where: { shareId: id }, attributes: ['itemId'], raw: true })
    const itemIds = [...new Set(edges.map((e: any) => String(e.itemId)))]
    await ShareItemMap.destroy({ where: { shareId: id } })
    let orphanItems = 0
    for (const itemId of itemIds) {
      const rest = await ShareItemMap.count({ where: { itemId } })
      if (rest === 0) {
        await ShareItem.destroy({ where: { id: itemId } })
        orphanItems++
      }
    }
    await ShareTagMap.destroy({ where: { shareId: id } })
    await ShareFilmMap.destroy({ where: { shareId: id } })
    return { orphanItems }
  }

  /**
   * 后台硬删除（2026-09-30 用户需求：详情页管理员可直接彻底清除，单条 + 批量共用清理链）。
   * 单条 = 管理员显式指定 id + 前端确认弹窗，任意状态行（含下架未删）均可直接物理清除；
   * 批量 = 回收站清理语义，仅已软删行生效（adminBatchHardDelete 内跳过活行）。
   */
  async adminHardDelete(id: string) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    const { orphanItems } = await this.purgeShareRelations(id)
    await (share as any).destroy({ force: true })
    logInfo(`[ShareService] 硬删除 shareId=${id.slice(0, 8)} 孤儿条目=${orphanItems}`)
    invalidateWorksCache()
    return { id, orphanItems }
  }

  /** 后台批量硬删除（多选；仅已软删行生效，未删/不存在自动跳过计入 skipped）。
   *  2026-10-06 批量化：逐条循环（每条查行→清关联→逐个判孤儿→删）在数百条时
   *  接口挂数十秒——改集合运算 + 事务，500 条毫秒级完成 */
  async adminBatchHardDelete(ids: string[]) {
    // 1. 筛出已软删行（未删/不存在 → skipped）
    const targets = await (this.shareRepo as unknown as { model: { findAll: (o: unknown) => Promise<any[]> } }).model.findAll({
      where: { id: ids, deletedAt: { [Op.ne]: null } },
      paranoid: false,
      attributes: ['id'],
    })
    const toDelete = targets.map((t: any) => t.id)
    const skipped = ids.length - toDelete.length
    if (!toDelete.length) return { deleted: 0, skipped }

    // 2. 受影响条目边 → 删边
    const edges = await ShareItemMap.findAll({ where: { shareId: toDelete }, attributes: ['itemId'], raw: true })
    const touchedItemIds = [...new Set(edges.map((e: any) => String(e.itemId)))]
    await ShareItemMap.destroy({ where: { shareId: toDelete } })

    // 3. 孤儿条目：删边后不再被任何 share 引用的（集合差集，替代逐条 count）
    const kept = touchedItemIds.length
      ? await ShareItemMap.findAll({
          where: { itemId: touchedItemIds, shareId: { [Op.notIn]: toDelete } },
          attributes: ['itemId'],
          group: ['itemId'],
          raw: true,
        })
      : []
    const keptSet = new Set(kept.map((k: any) => String(k.itemId)))
    const orphans = touchedItemIds.filter((id) => !keptSet.has(id))
    if (orphans.length) await ShareItem.destroy({ where: { id: orphans } })

    // 4. 标签/影片关联清理 + 主行批量物理删除（事务保证原子性）
    const sequelize = (this.shareRepo as unknown as { model: { sequelize: Sequelize } }).model.sequelize!
    await sequelize.transaction(async (t) => {
      await ShareTagMap.destroy({ where: { shareId: toDelete }, transaction: t })
      await ShareFilmMap.destroy({ where: { shareId: toDelete }, transaction: t })
      await Share.destroy({ where: { id: toDelete }, force: true, transaction: t })
    })

    logInfo(`[ShareService] 批量硬删除 ${toDelete.length} 条（跳过 ${skipped}，孤儿条目 ${orphans.length}）`)
    invalidateWorksCache()
    return { deleted: toDelete.length, skipped }
  }

  /** 后台恢复软删行：restore() 清 deletedAt 并复位上架（前端「恢复」按钮对软删行也走这里） */
  async adminRestore(id: string) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    await (share as any).restore()
    invalidateSitemapCache()
    invalidateWorksCache()
    return this.shareRepo.update(id, { status: SHARE_STATUS.ONLINE } as any)
  }

  /**
   * 后台批量上架/下架（管理端多选操作）
   * 仅允许 ONLINE/OFFLINE 互转；已删除行由 paranoid 条件自然排除，
   * 批量删除是破坏性动作，不开放（单条删除走既有 remove 接口）
   * @returns affected 实际更新行数
   */
  async adminBatchSetStatus(ids: string[], status: number) {
    if (!ids.length) throw new BusinessError('未选择任何记录', 400)
    if (status !== SHARE_STATUS.ONLINE && status !== SHARE_STATUS.OFFLINE) {
      throw new BusinessError('批量操作仅支持上架/下架', 400)
    }
    const affected = await this.shareRepo.updateWhere({ status }, { id: ids, deletedAt: null })
    if (affected > 0) {
      invalidateSitemapCache()
      invalidateWorksCache()
    }
    return { affected }
  }
}

export const shareService = new ShareService()
