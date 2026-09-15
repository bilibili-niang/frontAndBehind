/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import ShareRepository from '@/repository/ShareRepository'
import { SHARE_STATUS, type ShareSourceType } from '@/config/shareEnums'
import { buildShareListWhere } from './query'
import { shareTagService } from '@/service/Share/ShareTagService'
import { BusinessError } from '@behind/utils'
import { Op, Sequelize } from 'sequelize'
import seq from '@/config/db'

/**
 * FR-1 首页文件树门槛过滤（仅 C 端公开列表）：
 * JSON 路径 `'fileTree.tree' != null` 生成 `json_unquote(json_extract(...)) != 'null'`，
 * 双判 SQL NULL 与 JSON null（探测过但 tree=null 的资源如百度 -21 处罚态也算无树）。
 * JSON_EXTRACT 无索引全表扫——当前量级（数百行）可接受，过万需生成列+索引（需求 §3.5）
 */

export default class ShareService {
  private shareRepo: ShareRepository

  constructor() {
    this.shareRepo = new ShareRepository()
  }

  /**
   * 列表（分页 + 筛选 + 排序；公开调用方由 Controller 固定来源和状态）
   *
   * sort 白名单映射（FR-4）：拒绝任意列名防注入；所有排序追加 id 次级键，
   * 保证同值行分页稳定（爬取资源 createdAt 同秒入库大量存在）
   * publicScope（FR-1）：仅 C 端公开列表传 true——附加「有文件树」硬过滤，
   * 管理端不传看全量（无树资源留给管理员补探测/找回码）
   */
  async list(query: {
    current?: number
    size?: number
    keyword?: string
    categoryId?: string
    platform?: string
    status?: number
    linkStatus?: number
    sourceType?: ShareSourceType
    sort?: string
    publicScope?: boolean
    /** 标签 AND 筛选：资源需同时拥有全部给定标签 */
    tagIds?: string[]
    /** R5 TMDB 元数据筛选 */
    genre?: string
    yearFrom?: number
    yearTo?: number
  }) {
    const where: any = buildShareListWhere(query)
    if (query.tagIds?.length) {
      const taggedIds = await shareTagService.findShareIdsByAllTags(query.tagIds)
      if (!taggedIds?.length) {
        return { records: [], total: 0, current: query.current || 1, size: query.size || 20, pages: 0 }
      }
      where.id = { [Op.in]: taggedIds }
    }
    if (query.publicScope) {
      // HAS_TREE 门槛：JSON 路径双判（SQL NULL 与 JSON null 都算无树）。
      // buildShareListWhere 的 R5 元数据条件（genre/年份）已是 JSON 路径顶层键，直接并列 AND
      where['fileTree.tree'] = { [Op.ne]: null }
    }
    const SORT_WHITELIST: Record<string, any> = {
      createdAt: 'createdAt',
      viewCount: 'viewCount',
      updatedAt: 'updatedAt',
      // R5 评分排序：tmdbMeta JSON 列（未富化行 rating 为 NULL 排在后）；
      // JSON 函数取值走 ORM fn 表达式（fn 组合是官方抽象层，非裸 SQL 字符串）
      rating: Sequelize.fn('JSON_EXTRACT', Sequelize.col('tmdbMeta'), Sequelize.literal("'$.rating'"))
    }
    const sortField = query.sort ? SORT_WHITELIST[query.sort] : undefined
    const order: any[] = [[sortField || 'createdAt', 'DESC'], ['id', 'ASC']]

    const page = await this.shareRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order }
      // 不传 paranoid:false：Share 模型 paranoid:true，默认滤掉软删行（deletedAt 非空），
      // 已删除记录管理列表/批量操作均不可见；恢复走 adminDetail（paranoid:false）单条入口
    )
    // 嵌入标签（一次查询避免 N+1）
    const tagMap = await shareTagService.getTagsForShares((page.records as any[]).map(r => r.id))
    return {
      ...page,
      records: (page.records as any[]).map(r => ({ ...r.get({ plain: true }), tags: tagMap.get(r.id) ?? [] }))
    }
  }

  /** C 端落地页统计（公开）：仅统计上架资源，软删由 paranoid 自动过滤 */
  async stats() {
    return this.shareRepo.stats()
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
      categoryId: data.categoryId,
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
      recoveryPages: data.recoveryPages,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      deletedAt: data.deletedAt,
      tags: await shareTagService.getShareTags(id)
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

  /**
   * 行的作品归属（2026-09-15 works 驱动聚合）：
   * tmdbMeta 主绑定 ∪ aiReviewResult.works 内容清单（tmdbId>0）。
   * 一部作品对应多个资源；一个资源可含多部作品/多季——按 tmdbId 收集季覆盖（coveredSeasons）。
   */
  private workMembershipOf(plain: any): Map<string, number[]> {
    const map = new Map<string, number[]>()
    const addKey = (tmdbId: any, seasonNumber?: any) => {
      const id = Number(tmdbId)
      if (!Number.isFinite(id) || id <= 0) return
      const key = String(id)
      const seasons = map.get(key) ?? []
      const sn = Number(seasonNumber)
      if (Number.isFinite(sn) && sn >= 1) seasons.push(sn)
      map.set(key, seasons)
    }
    addKey(plain.tmdbMeta?.tmdbId)
    for (const w of plain.aiReviewResult?.works ?? []) addKey(w.tmdbId, w.seasonNumber)
    return map
  }

  /** 组内命中某 tmdbId 的作品元数据：优先成员主绑定，缺失回退 works 富化项（未绑定资源也能出海报/年份） */
  private workMetaOf(plain: any, key: string): any {
    const meta = plain.tmdbMeta
    if (meta?.tmdbId != null && String(Number(meta.tmdbId)) === key) return meta
    return (plain.aiReviewResult?.works ?? []).find((w: any) => w.tmdbId != null && String(Number(w.tmdbId)) === key) ?? null
  }

  /**
   * R3 作品聚合列表（公开）：按作品归属分组取代表行（活链 > 有树 > 高浏览 > 稳定 id）。
   * 实现说明：ORM 查全量公开口径行后在 JS 内存分组——当前量级（数千行）远低于需要
   * 窗口函数的阈值，内存分组分页比原生 SQL 更可维护（模型校验/paranoid 自动带上）。
   * works 驱动：多作品合集资源会同时出现在它包含的每部作品分组下。
   */
  async listWorks(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const current = Math.max(1, Number(query.current) || 1)
    const size = Math.min(50, Math.max(1, Number(query.size)) || 20)
    // 业务筛选复用列表 where 构造（keyword/platform/genre/年份），挂在 Op.and 上；
    // 仓储层 buildPublicScopeWhere 会把它与 HAS_TREE 门槛合并而非覆盖
    const listWhere = buildShareListWhere({
      keyword: query.keyword,
      platform: query.platform,
      genre: query.genre,
      yearFrom: query.yearFrom,
      yearTo: query.yearTo
    })
    const extra: Record<string | symbol, unknown> = { [Op.and]: [listWhere] }
    // 标签 AND 筛选：资源需同时拥有全部给定标签（与列表 list 同口径）
    if (query.tagIds?.length) {
      const taggedIds = await shareTagService.findShareIdsByAllTags(query.tagIds)
      if (!taggedIds?.length) {
        return { records: [], total: 0, current, size, pages: 0 }
      }
      extra.id = { [Op.in]: taggedIds }
    }
    const rows = await this.shareRepo.findPublicScopeRows(extra)

    // JS 分组：作品归属 = tmdbMeta ∪ works 清单；无任何归属的行用自身 id 兜底（各自成组平铺）
    const groups = new Map<string, { members: any[]; seasons: Set<number>; workMeta: any | null }>()
    for (const row of rows) {
      const plain = row.get({ plain: true }) as any
      const membership = this.workMembershipOf(plain)
      const keys = [...membership.keys()]
      for (const key of keys.length > 0 ? keys : [`id-${plain.id}`]) {
        const g = groups.get(key) ?? { members: [], seasons: new Set<number>(), workMeta: null }
        g.members.push(plain)
        for (const s of membership.get(key) ?? []) g.seasons.add(s)
        g.worksMeta = g.worksMeta ?? this.workMetaOf(plain, key)
        groups.set(key, g)
      }
    }

    // 组内代表：活链 > 有树 > viewCount > id（rows 已按 viewCount 有序，组内需重排）
    const byVersionPriority = (a: any, b: any) => {
      const aValid = Number(a.linkStatus) === 1 ? 1 : 0
      const bValid = Number(b.linkStatus) === 1 ? 1 : 0
      if (aValid !== bValid) return bValid - aValid
      const aTree = a.fileTree?.tree ? 1 : 0
      const bTree = b.fileTree?.tree ? 1 : 0
      if (aTree !== bTree) return bTree - aTree
      if (Number(a.viewCount) !== Number(b.viewCount)) return Number(b.viewCount) - Number(a.viewCount)
      return String(a.id) < String(b.id) ? -1 : 1
    }

    const groupList = [...groups.entries()].map(([key, g]) => {
      const rep = [...g.members].sort(byVersionPriority)[0]
      const workMeta = g.worksMeta ?? this.workMetaOf(rep, key)
      return { key, rep, workMeta, coveredSeasons: [...g.seasons], versionCount: g.members.length }
    })
    // 组间排序：按代表行的热度/收录时间
    groupList.sort((a, b) => {
      if (query.sort === 'createdAt') {
        return new Date(b.rep.createdAt).getTime() - new Date(a.rep.createdAt).getTime() || String(a.rep.id) < String(b.rep.id) ? -1 : 1
      }
      return Number(b.rep.viewCount) - Number(a.rep.viewCount) || (String(a.rep.id) < String(b.rep.id) ? -1 : 1)
    })

    const total = groupList.length
    const page = groupList.slice((current - 1) * size, (current - 1) * size + size)
    return {
      records: page.map(({ rep, workMeta, coveredSeasons, versionCount }) => this.pluckWorkCard(rep, versionCount, { workMeta, coveredSeasons })),
      total,
      current,
      size,
      pages: Math.ceil(total / size)
    }
  }

  /** R3 作品卡片字段裁剪（workMeta=组命中的作品元数据；coveredSeasons=代表资源对该作品的季覆盖） */
  private pluckWorkCard(r: any, versionCount = 1, opts: { workMeta?: any | null; coveredSeasons?: number[] } = {}) {
    const meta = opts.workMeta ?? r.tmdbMeta ?? null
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
      rating: meta?.voteAverage ?? null,
      fileCount: r.fileTree?.fileCount ?? null,
      versionCount: Number(versionCount || 1),
      /** 代表资源覆盖该作品的季（多季合集资源：如 [1,2,3,4,5]；空数组=整部/非剧集） */
      coveredSeasons: [...(opts.coveredSeasons ?? [])].sort((a, b) => a - b)
    }
  }

  /**
   * R3 作品版本列表（公开）：同一作品（tmdbMeta 主绑定 ∪ works 清单命中）的全部资源，活链优先。
   * 一个资源含该作品多季时整体入列，versions[].coveredSeasons 带季覆盖信息。
   */
  async workVersions(tmdbId: string) {
    const id = Number(tmdbId)
    if (!Number.isFinite(id) || id <= 0) throw new BusinessError('tmdbId 非法', 400)
    const key = String(id)
    const rows = await this.shareRepo.findPublicScopeRows()
    const members: Array<{ plain: any; seasons: number[] }> = []
    for (const row of rows) {
      const plain = row.get({ plain: true }) as any
      const seasons = this.workMembershipOf(plain).get(key)
      if (seasons) members.push({ plain, seasons })
    }
    // 活链优先（viewCount 已序，仅按健康度稳定重排）
    members.sort((a, b) => (Number(b.plain.linkStatus) === 1 ? 1 : 0) - (Number(a.plain.linkStatus) === 1 ? 1 : 0))
    // 作品头信息：任一成员命中元数据（主绑定优先语义在 workMetaOf 内）
    const head = members.map((m) => this.workMetaOf(m.plain, key)).find(Boolean) ?? null
    return {
      tmdbId: id,
      tmdbTitle: head?.title || null,
      year: head?.year ?? null,
      posterPath: head?.posterPath ?? null,
      rating: head?.voteAverage ?? null,
      versions: members.map(({ plain, seasons }) => {
        const workEntry = (plain.aiReviewResult?.works ?? []).find((w: any) => w.tmdbId != null && String(Number(w.tmdbId)) === key)
        return {
          id: plain.id,
          title: plain.title,
          platform: plain.platform,
          // 版本卡复用 ResourceCard：主绑定海报优先，未绑定资源回退 works 富化海报（同作品同图）
          posterPath: plain.tmdbMeta?.posterPath ?? workEntry?.posterPath ?? null,
          hasExtractCode: !!plain.extractCode,
          linkStatus: Number(plain.linkStatus),
          linkCheckedAt: plain.linkCheckedAt,
          viewCount: Number(plain.viewCount || 0),
          fileCount: plain.fileTree?.fileCount ?? null,
          createdAt: plain.createdAt,
          /** 该资源覆盖此作品的季（多季合集：[1,2,3]；空=整部/电影/未识别季） */
          coveredSeasons: [...new Set(seasons)].sort((a, b) => a - b)
        }
      })
    }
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
        rating: r.tmdbMeta?.rating ?? null
      }
    })
  }

  /** 详情（viewCount +1 原子操作；C 端口径：下架/删除资源一律不可见） */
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

    // 原子 +1（避免并发覆盖）
    await seq.transaction(async transaction => {
      await (seq.models.Share as any).increment('viewCount', {
        by: 1,
        where: { id },
        transaction
      })
    })

    await share.reload()
    const plain = share.get({ plain: true }) as any
    plain.tags = await shareTagService.getShareTags(id)
    return plain
  }

  /** 后台设置运营状态（上架/下架互转；查找带 paranoid:false 兼容软删行恢复前操作） */
  async adminSetStatus(id: string, status: number) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    return this.shareRepo.update(id, { status } as any)
  }

  /**
   * 后台删除（单条）：paranoid 软删写 deletedAt（非 status 状态位）。
   * C 端所有查询由 paranoid 自动滤掉软删行；管理端列表/详情带 paranoid:false 仍可见可恢复
   */
  async adminRemove(id: string) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    await (share as any).destroy()
    return { id }
  }

  /** 后台恢复软删行：restore() 清 deletedAt 并复位上架（前端「恢复」按钮对软删行也走这里） */
  async adminRestore(id: string) {
    const share = await this.shareRepo.findById(id, { paranoid: false })
    if (!share) throw new BusinessError('分享不存在', 404)
    await (share as any).restore()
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
    return { affected }
  }
}

export const shareService = new ShareService()
