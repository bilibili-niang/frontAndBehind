/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import ShareRepository from '@/repository/ShareRepository'
import { SHARE_STATUS, TMDB_GENRE_WHITELIST, type ShareSourceType } from '@/config/shareEnums'
import { buildShareListWhere } from './query'
import { shareTagService } from '@/service/Share/ShareTagService'
import { BusinessError } from '@behind/utils'
import { Op, Sequelize } from 'sequelize'
import seq from '@/config/db'

/** JSON_OBJECT 投影数值安全转换（tmdbMetaCard 子字段为字符串，前端契约要 number） */
function numOrNull(v: unknown): number | null {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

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
      tags: await shareTagService.getShareTags(id),
      // P5-8.6：详情页"包含作品"区数据从 film/map 投影（替代原 aiReviewResult.works JSON 字段）
      worksFilms: await this.shareRepo.findShareWorks(id)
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
   * 读口径（5.6 迁移，2026-09-17）：默认三级模型（share_film_map + share_film），
   * env THREE_MODEL_READ=legacy 逃生回旧 JSON 口径（tmdbMeta ∪ aiReviewResult.works）。
   * 部署顺序⚠️：远程库三表为空，须先同步 DDL + 影子迁移再部署本口径，否则作品页为空。
   */
  async listWorks(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    if (process.env.THREE_MODEL_READ === 'legacy') return this.listWorksLegacy(query)
    return this.listWorksViaMap(query)
  }

  /** 解析标签/genre 公共入参（两种口径共用），返回规范化筛选；empty 非 null 表示标签筛出空集直接返回 */
  private async resolveWorksFilters(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }): Promise<{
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

  /** legacy JSON 口径：归属 = tmdbMeta 主绑定 ∪ aiReviewResult.works 清单（THREE_MODEL_READ=legacy 时启用） */
  private async listWorksLegacy(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const { empty, taggedIds, current, size, genre } = await this.resolveWorksFilters(query)
    if (empty) return empty
    const rows = await this.shareRepo.findWorkGroupRows(
      {
        keyword: query.keyword,
        platform: query.platform,
        genre,
        yearFrom: query.yearFrom,
        yearTo: query.yearTo,
        ids: taggedIds
      },
      query.sort === 'createdAt' ? 'createdAt' : 'hot'
    )

    // JS 分组：归属键 = 主绑定 ∪ works 投影；无任何归属的行用自身 id 兜底（各自成组平铺）
    interface WorkGroup {
      members: any[]
      seasons: Set<number>
      /** 组内存在主绑定命中该键的成员（组元数据直接取其 tmdbMetaCard，免二段查询） */
      metaHit: boolean
      /** 二段查询兜底：代表行 works 清单中命中组键的条目（组内无主绑定成员时用） */
      workMetaFallback: any | null
    }
    const groups = new Map<string, WorkGroup>()
    for (const plain of rows as any[]) {
      plain.tmdbMetaCard = this.parseJsonValue(plain.tmdbMetaCard)
      const metaKey = this.workKeyOf(plain.tmdbMetaCard?.tmdbId)
      const keys = new Map<string, number[]>()
      if (metaKey) keys.set(metaKey, [])
      const workTmdbIds = this.parseJsonValue<number[]>(plain.workTmdbIds) ?? []
      const workSeasons = this.parseJsonValue<number[]>(plain.workSeasons) ?? []
      workTmdbIds.forEach((tid, i) => {
        const key = this.workKeyOf(tid)
        if (!key) return
        const arr = keys.get(key) ?? []
        const sn = Math.floor(Number(workSeasons?.[i]))
        if (Number.isFinite(sn) && sn >= 1) arr.push(sn)
        keys.set(key, arr)
      })
      for (const key of keys.size > 0 ? [...keys.keys()] : [`id-${plain.id}`]) {
        const g = groups.get(key) ?? { members: [], seasons: new Set<number>(), metaHit: false, workMetaFallback: null }
        g.members.push(plain)
        for (const s of keys.get(key) ?? []) g.seasons.add(s)
        if (key === metaKey) g.metaHit = true
        groups.set(key, g)
      }
    }

    // 组内代表：活链 > viewCount > id（公开口径行均有树，不再比树存在性；rows 已按 viewCount 有序）
    const byVersionPriority = (a: any, b: any) => {
      const aValid = Number(a.linkStatus) === 1 ? 1 : 0
      const bValid = Number(b.linkStatus) === 1 ? 1 : 0
      if (aValid !== bValid) return bValid - aValid
      if (Number(a.viewCount) !== Number(b.viewCount)) return Number(b.viewCount) - Number(a.viewCount)
      return String(a.id) < String(b.id) ? -1 : 1
    }

    const groupList = [...groups.entries()].map(([key, g]) => {
      const rep = [...g.members].sort(byVersionPriority)[0]
      // 组元数据：主绑定命中成员的卡片元数据优先（同组内查找），缺失由当前页二段查询兜底
      const metaMember = g.metaHit ? g.members.find((m) => this.workKeyOf(m.tmdbMetaCard?.tmdbId) === key) : null
      return { key, rep, group: g, metaMember, versionCount: g.members.length }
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

    // 二段查询（仅当前页 ≤20 行）：主绑定未命中的组，从代表行 works 清单取作品元数据兜底
    const needMeta = page.filter(({ group, metaMember }) => !metaMember)
    if (needMeta.length > 0) {
      const metaRows = await this.shareRepo.findWorksListByIds(needMeta.map(({ rep }) => rep.id))
      const worksById = new Map<string, any[] | null>(
        metaRows.map((r: any) => {
          const plain = r.get({ plain: true }) as any
          return [plain.id, this.parseJsonValue<any[]>(plain.worksList)]
        })
      )
      for (const entry of needMeta) {
        const works = worksById.get(entry.rep.id) ?? []
        entry.group.workMetaFallback = works.find((w: any) => this.workKeyOf(w?.tmdbId) === entry.key) ?? null
      }
    }

    return {
      records: page.map(({ key, rep, group, metaMember, versionCount }) =>
        this.pluckWorkCard(rep, versionCount, {
          workMeta: metaMember?.tmdbMetaCard ?? group.workMetaFallback ?? null,
          coveredSeasons: [...group.seasons]
        })
      ),
      total,
      current,
      size,
      pages: Math.ceil(total / size)
    }
  }

  /**
   * 三级模型口径（5.6 读迁移默认）：归属 = share_film_map × share_film 的影片 tmdbId 集合，
   * 卡片元数据取该作品影片行（季 0 优先），不再读 tmdbMeta / aiReviewResult.works。
   * 多作品合集资源同时出现在它映射到的每部作品分组下（与 legacy 语义一致）。
   */
  private async listWorksViaMap(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const { empty, taggedIds, current, size, genre } = await this.resolveWorksFilters(query)
    if (empty) return empty
    const rows = await this.shareRepo.findWorkGroupRowsViaMap(
      { platform: query.platform, ids: taggedIds },
      query.sort === 'createdAt' ? 'createdAt' : 'hot'
    )

    // 平行行 → 按资源聚合影片（一资源多影片；无映射影片的资源单行 films=[]）
    interface WorkFilm { tmdbId: number; season: number; title: string; originalTitle: string | null; genres: string[]; poster: string | null; year: number | null; vote: number | null }
    interface ShareRow { id: string; title: string; platform: string; extractCode: string | null; linkStatus: number; linkCheckedAt: Date | null; viewCount: number; createdAt: Date; fileCountPath: number | null; films: WorkFilm[] }
    const byShare = new Map<string, ShareRow>()
    for (const r of rows as any[]) {
      let s = byShare.get(r.id)
      if (!s) {
        s = { id: r.id, title: r.title, platform: r.platform, extractCode: r.extractCode, linkStatus: r.linkStatus, linkCheckedAt: r.linkCheckedAt, viewCount: r.viewCount, createdAt: r.createdAt, fileCountPath: r.fileCountPath, films: [] }
        byShare.set(r.id, s)
      }
      const tid = Math.floor(Number(r.filmTmdbId))
      if (Number.isFinite(tid) && tid > 0) {
        let genres: string[] = []
        if (Array.isArray(r.filmGenres)) genres = r.filmGenres.map(String)
        else if (typeof r.filmGenres === 'string') { try { genres = JSON.parse(r.filmGenres) ?? [] } catch { genres = [] } }
        s.films.push({
          tmdbId: tid, season: Math.floor(Number(r.filmSeason)) || 0,
          title: r.filmTitle, originalTitle: r.filmOriginalTitle ?? null, genres,
          poster: r.filmPoster, year: r.filmYear, vote: r.filmVote
        })
      }
    }

    // 分组：资源 → 其映射影片的 tmdbId 键；无可归键的资源以自身 id 兜底（各自成组平铺）。
    // 组元数据取「全组范围内的季 0 整剧行」——首个成员可能只含某季影片（如只有第 2 季），
    // 必须让位给后续成员带来的季 0 行，否则卡片标题/年份会被季行顶替（parity 实测踩坑）。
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

    // 作品维度筛选在分组后判定（组级语义）：作品的任一影片命中类型/年代/关键词才算命中。
    // 不下推 SQL 的原因：多作品合集资源会被任一影片的 EXISTS 拉进不相干分组（动作 296 虚高到 625 实测）。
    const kw = query.keyword?.trim().toLowerCase()
    const yearFrom = Math.floor(Number(query.yearFrom))
    const yearTo = Math.floor(Number(query.yearTo))
    const hasYear = (Number.isFinite(yearFrom) && yearFrom > 1900) || (Number.isFinite(yearTo) && yearTo > 1900)
    const needFilter = Boolean(genre || hasYear || kw)
    const groupHit = (g: WorkGroup): boolean => {
      if (!needFilter) return true
      const genreHit = !genre || g.films.some((f) => f.genres.includes(genre!))
      const yearHit = !hasYear || g.films.some((f) => Number.isFinite(f.year) && Number(f.year) > 1900
        && (!Number.isFinite(yearFrom) || !yearFrom || yearFrom <= 1900 || Number(f.year) >= yearFrom)
        && (!Number.isFinite(yearTo) || !yearTo || yearTo <= 1900 || Number(f.year) <= yearTo))
      const kwHit = !kw || g.films.some((f) => (f.title || '').toLowerCase().includes(kw!) || (f.originalTitle || '').toLowerCase().includes(kw!))
        || g.members.some((m) => (m.title || '').toLowerCase().includes(kw!))
      return genreHit && yearHit && kwHit
    }

    const groupList = [...groups.entries()]
      .filter(([, g]) => groupHit(g))
      .map(([key, g]) => ({
        key,
        rep: [...g.members].sort(this.workRepComparator)[0],
        group: g,
        versionCount: g.members.length
      }))
    // 组间排序：按代表行的热度/收录时间
    groupList.sort((a, b) => {
      if (query.sort === 'createdAt') {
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
          coveredSeasons: [...group.seasons]
        })
      ),
      total,
      current,
      size,
      pages: Math.ceil(total / size)
    }
  }

  /** R3 作品卡片字段裁剪（workMeta=组命中的作品元数据；coveredSeasons=全组对该作品的季覆盖） */
  private pluckWorkCard(r: any, versionCount = 1, opts: { workMeta?: any | null; coveredSeasons?: number[] } = {}) {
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
      versionCount: Number(versionCount || 1),
      /** 全组资源对该作品的季覆盖（多季合集：如 [1,2,3,4,5]；空=整部/非剧集） */
      coveredSeasons: [...(opts.coveredSeasons ?? [])].sort((a, b) => a - b)
    }
  }

  /**
   * R3 作品版本列表（公开）：同一作品的全部资源，活链优先。
   * 读口径（5.6 迁移，2026-09-17）：默认三级模型（归属与头元数据/季覆盖全走 film/map），
   * env THREE_MODEL_READ=legacy 逃生回 JSON 口径。一个资源含该作品多季时整体入列。
   */
  async workVersions(tmdbId: string) {
    const id = Math.floor(Number(tmdbId))
    if (!Number.isFinite(id) || id <= 0) throw new BusinessError('tmdbId 非法', 400)
    if (process.env.THREE_MODEL_READ === 'legacy') return this.workVersionsLegacy(id)
    return this.workVersionsViaMap(id)
  }

  /** legacy JSON 口径：归属 = 主绑定 ∪ works 清单命中，元数据从资源行 JSON 投影 */
  private async workVersionsLegacy(id: number) {
    const rows = await this.shareRepo.findWorkVersionRows(id)
    const members = rows.map((r) => r.get({ plain: true }) as any)
    // 活链优先（viewCount 已序，仅按健康度稳定重排）
    members.sort((a, b) => (Number(b.linkStatus) === 1 ? 1 : 0) - (Number(a.linkStatus) === 1 ? 1 : 0))

    // 作品头信息：主绑定成员的卡片元数据优先；未绑定作品组从 works 清单条目兜底
    const headMeta = members.map((m) => (this.workKeyOf(m.tmdbMetaCard?.tmdbId) === String(id) ? m.tmdbMetaCard : null)).find(Boolean) ?? null
    let headWork: any = null
    if (!headMeta) {
      for (const m of members) {
        const works = this.parseJsonValue(m.worksList) ?? []
        headWork = works.find((w: any) => this.workKeyOf(w?.tmdbId) === String(id)) ?? null
        if (headWork) break
      }
    }
    const headTitle = headMeta?.title ?? (headWork ? String(headWork.title || '').replace(/\s*第\s*[0-9一二三四五六七八九十百]+\s*季\s*$/, '').trim() : null)

    return {
      tmdbId: id,
      tmdbTitle: headTitle || null,
      year: headMeta?.year ?? headWork?.year ?? null,
      posterPath: headMeta?.posterPath ?? headWork?.posterPath ?? null,
      rating: numOrNull(headMeta?.voteAverage ?? headWork?.voteAverage),
      versions: members.map((plain) => {
        const works = this.parseJsonValue(plain.worksList) ?? []
        // 该资源对本作品的 works 条目（季覆盖 + 未绑定时的海报来源）
        const matched = works.filter((w: any) => this.workKeyOf(w?.tmdbId) === String(id))
        const covered = [...new Set(matched.map((w: any) => Math.floor(Number(w.seasonNumber))).filter((sn) => Number.isFinite(sn) && sn >= 1))].sort((a, b) => a - b)
        return {
          id: plain.id,
          title: plain.title,
          platform: plain.platform,
          // 版本卡复用 ResourceCard：works 命中条目海报优先（同作品同图），主绑定海报兜底
          posterPath: matched.find((w: any) => w.posterPath)?.posterPath ?? plain.tmdbMetaCard?.posterPath ?? null,
          hasExtractCode: !!plain.extractCode,
          linkStatus: Number(plain.linkStatus),
          linkCheckedAt: plain.linkCheckedAt,
          viewCount: Number(plain.viewCount || 0),
          fileCount: plain.fileCountPath ?? null,
          createdAt: plain.createdAt,
          /** 该资源覆盖此作品的季（多季合集：[1,2,3]；空=整部/电影/未识别季） */
          coveredSeasons: covered
        }
      })
    }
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
        createdAt: plain.createdAt,
        /** 该资源覆盖此作品的季（多季合集：[1,2,3]；空=整部/电影/未识别季） */
        coveredSeasons: (seasonsByShare.get(String(plain.id)) ?? []).sort((a, b) => a - b)
      }))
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
        // TMDB 评分存于 voteAverage（与 pluckWorkCard 同源修正；rating 字段不存在恒 null）
        rating: numOrNull(r.tmdbMeta?.voteAverage)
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
