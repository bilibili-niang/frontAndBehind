/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import ShareRepository from '@/repository/ShareRepository'
import { shareItemService } from '@/service/Share/ItemService'
import ShareItem from '@/schema/share/ShareItem'
import ShareItemMap from '@/schema/share/ShareItemMap'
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
    /** 0922 T6.3：AI 审查状态筛选（管理端） */
    aiReviewStatus?: string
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
    // 0922 落地页随机推荐：sort=random 走 ORDER BY RAND()（当前量级 3k 行全表排序无压力；
    // fn 是官方抽象层非裸 SQL。随机排序无方向语义，单元素数组不加 DESC/ASC）
    const order: any[] =
      query.sort === 'random'
        ? [[Sequelize.fn('RAND')]]
        : [[sortField || 'createdAt', 'DESC'], ['id', 'ASC']]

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

  /** 平台筛选选项（公开口径）：库内实际有资源的平台 + 数量，供作品广场筛选下拉动态生成 */
  async listPlatforms() {
    return this.shareRepo.countPlatformGroups()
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
   * 读口径（5.6 迁移 + P5-8.8 收尾）：三级模型（share_film_map + share_film），legacy JSON 灰度逃生口已下线。
   * 部署顺序⚠️：远程库三表为空，须先同步 DDL + 影子迁移再部署本口径，否则作品页为空。
   */
  async listWorks(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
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

  /**
   * 三级模型口径（5.6 读迁移默认）：归属 = share_film_map × share_film 的影片 tmdbId 集合，
   * 卡片元数据取该作品影片行（季 0 优先），不再读 tmdbMeta / aiReviewResult.works。
   * 多作品合集资源同时出现在它映射到的每部作品分组下（与 legacy 语义一致）。
   */
  private async listWorksViaMap(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const { empty, taggedIds, current, size, genre } = await this.resolveWorksFilters(query)
    if (empty) return empty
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
    const fast = !genre && !hasYear && !kw && order !== 'rating'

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
    const groupList = grouped.list.filter(({ group }) => this.workGroupHit(group, genre, yearFrom, yearTo, kw))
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
    films: Array<{ shareId: string; tmdbId: number; seasonNumber: number; title: string; originalTitle: string | null; genres: string[] | null; posterPath: string | null; year: number | null; voteAverage: number | null }>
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
        rows.push({ ...s, filmTmdbId: null, filmSeason: null, filmTitle: null, filmOriginalTitle: null, filmGenres: null, filmPoster: null, filmYear: null, filmVote: null })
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
    interface WorkFilm { tmdbId: number; season: number; title: string; originalTitle: string | null; genres: string[]; poster: string | null; year: number | null; vote: number | null }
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
        s.films.push({
          tmdbId: tid, season: Math.floor(Number(r.filmSeason)) || 0,
          title: r.filmTitle, originalTitle: r.filmOriginalTitle ?? null, genres,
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
    yearFrom: number,
    yearTo: number,
    kw: string | undefined
  ): boolean {
    const hasYear = (Number.isFinite(yearFrom) && yearFrom > 1900) || (Number.isFinite(yearTo) && yearTo > 1900)
    if (!genre && !hasYear && !kw) return true
    const genreHit = !genre || g.films.some((f) => f.genres.includes(genre!))
    const yearHit = !hasYear || g.films.some((f) => Number.isFinite(f.year) && Number(f.year) > 1900
      && (!Number.isFinite(yearFrom) || !yearFrom || yearFrom <= 1900 || Number(f.year) >= yearFrom)
      && (!Number.isFinite(yearTo) || !yearTo || yearTo <= 1900 || Number(f.year) <= yearTo))
    const kwHit = !kw || g.films.some((f) => (f.title || '').toLowerCase().includes(kw!) || (f.originalTitle || '').toLowerCase().includes(kw!))
      || g.members.some((m) => (m.title || '').toLowerCase().includes(kw!))
    return genreHit && yearHit && kwHit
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
   * 热度排序两段式（条目表无 viewCount 列，SQL 无法直接按热度排序）：
   * 候选条目 ids → 边表批查（含隐藏边，status=1 自行过滤）→ 公开口径 share 行批查（id+viewCount 投影）
   * → JS 按 itemId 汇总 sum(viewCount) 降序（并列按 id 稳定序）。候选量级=条目总数
   * （当前数百、未来数千可控），两段批查 + 内存排序在此量级毫秒级。
   * 非公开成员边不计热度——与卡片 viewCount=公开成员之和保持同口径。
   */
  private async rankItemIdsByHot(itemIds: string[]): Promise<string[]> {
    if (!itemIds.length) return []
    const edges = (await shareItemService.listEdgesByItemIds(itemIds)).filter((e: any) => Number(e.status) === 0)
    const shareIds = [...new Set(edges.map((e: any) => String(e.shareId)))]
    const shareRows = shareIds.length
      ? await (seq.models.Share as any).findAll({
          where: this.shareRepo.buildPublicScopeWhere({ id: { [Op.in]: shareIds } }),
          attributes: ['id', 'viewCount'],
          raw: true
        })
      : []
    const viewByShare = new Map<string, number>((shareRows as any[]).map((r: any) => [String(r.id), Number(r.viewCount) || 0]))
    const hotByItem = new Map<string, number>()
    for (const e of edges) {
      const view = viewByShare.get(String(e.shareId))
      if (view === undefined) continue
      hotByItem.set(String(e.itemId), (hotByItem.get(String(e.itemId)) ?? 0) + view)
    }
    return itemIds
      .map((id) => String(id))
      .sort((a, b) => (hotByItem.get(b) ?? 0) - (hotByItem.get(a) ?? 0) || (a < b ? -1 : 1))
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
   * R3-item 首页条目列表（公开）。0923-item-normalize 规范化后直分页条目表，total 精确：
   * share_item 已是全站唯一条目实体（groupKey 唯一），首页 = 条目表分页 + 当页批查成员拼卡，
   * 不再「查全量资源行 + 内存分组」。kw 只搜条目 title/originalTitle（卡=条目后语义自洽，
   * 不再搜资源标题）。特殊路径：
   * - platform/tagIds 是 share 维度条件，条目表无对应列——先降维：公开 share ids → 边表收敛成 itemIds 约束
   * - genre 是 JSON 数组字段无法 SQL 过滤——退化内存路径（全量查 → JS 过滤 → 排序切片，total=过滤后长度）
   * - hot 排序：条目表无 viewCount，两段式（候选 ids → 公开成员 viewCount 求和 → JS 排序取当页）
   */
  async listItems(query: { current?: number; size?: number; keyword?: string; sort?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; tagIds?: string[] }) {
    const { empty, taggedIds, current, size, genre } = await this.resolveWorksFilters(query)
    if (empty) return empty
    const order: 'hot' | 'createdAt' | 'rating' =
      query.sort === 'createdAt' ? 'createdAt' : query.sort === 'rating' ? 'rating' : 'hot'
    const kw = query.keyword?.trim().toLowerCase() || undefined
    const yearFrom = Math.floor(Number(query.yearFrom))
    const yearTo = Math.floor(Number(query.yearTo))
    const hasYearFrom = Number.isFinite(yearFrom) && yearFrom > 1900
    const hasYearTo = Number.isFinite(yearTo) && yearTo > 1900

    // share 维度过滤降维：公开口径 share ids（仅 id 投影）→ 正常边（status=0）→ 去重 itemIds；任一环为空即空页
    let itemIdsConstraint: string[] | undefined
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
      const itemIds = [...new Set(edgeRows.map((r: any) => String(r.itemId)))]
      if (!itemIds.length) return { records: [], total: 0, current, size, pages: 0 }
      itemIdsConstraint = itemIds
    }

    // 主查询条件（条目表自身维度：状态 / kw / 年份；itemIds 约束来自上面的降维）
    const where: Record<string | symbol, any> = { status: 0 }
    if (itemIdsConstraint) where.id = { [Op.in]: itemIdsConstraint }
    if (kw) {
      where[Op.or] = [{ title: { [Op.like]: `%${kw}%` } }, { originalTitle: { [Op.like]: `%${kw}%` } }]
    }
    if (hasYearFrom || hasYearTo) {
      where.year = {
        ...(hasYearFrom ? { [Op.gte]: yearFrom } : {}),
        ...(hasYearTo ? { [Op.lte]: yearTo } : {})
      }
    }

    // genre 内存路径：genres 是 JSON 数组列，SQL 过滤无 ORM 表达——按上述 where 全量查 → JS 过滤 → 排序 → 切片
    if (genre) {
      const rows = (await ShareItem.findAll({
        where,
        attributes: [...ITEM_CARD_ATTRIBUTES, 'genres'],
        raw: true
      })) as any[]
      const hit = rows.filter((r: any) => toGenreArray(r.genres).includes(genre!))
      let ordered: any[]
      if (order === 'hot') {
        const byId = new Map<string, any>(hit.map((r: any) => [String(r.id), r]))
        ordered = (await this.rankItemIdsByHot(hit.map((r: any) => String(r.id))))
          .map((id) => byId.get(id))
          .filter(Boolean)
      } else {
        ordered = [...hit].sort((a: any, b: any) => {
          if (order === 'rating') {
            const av = a.voteAverage == null ? -1 : Number(a.voteAverage)
            const bv = b.voteAverage == null ? -1 : Number(b.voteAverage)
            return bv - av || (String(a.id) < String(b.id) ? -1 : 1)
          }
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || (String(a.id) < String(b.id) ? -1 : 1)
        })
      }
      const total = hit.length
      const records = await this.buildItemCards(ordered.slice((current - 1) * size, (current - 1) * size + size))
      return { records, total, current, size, pages: Math.ceil(total / size) }
    }

    // hot：两段式排序取当页 ids（仅 id 投影轻量查候选），再回查完整条目并保持顺序
    if (order === 'hot') {
      const candidates = (await ShareItem.findAll({ where, attributes: ['id'], raw: true })) as any[]
      const orderedIds = await this.rankItemIdsByHot(candidates.map((r: any) => String(r.id)))
      const total = orderedIds.length
      const pageIds = orderedIds.slice((current - 1) * size, (current - 1) * size + size)
      const itemRows = pageIds.length
        ? ((await ShareItem.findAll({
            where: { id: { [Op.in]: pageIds }, status: 0 },
            attributes: [...ITEM_CARD_ATTRIBUTES],
            raw: true
          })) as any[])
        : []
      const byId = new Map<string, any>(itemRows.map((r: any) => [String(r.id), r]))
      const records = await this.buildItemCards(pageIds.map((id) => byId.get(id)).filter(Boolean))
      return { records, total, current, size, pages: Math.ceil(total / size) }
    }

    // rating / createdAt：SQL 直分页（rating 用 literal 实现 nulls last，无评分垫底）
    const page = await ShareItem.findAndCountAll({
      where,
      attributes: [...ITEM_CARD_ATTRIBUTES],
      order:
        order === 'rating'
          ? [
              [Sequelize.literal('`ShareItem`.`voteAverage` IS NULL'), 'ASC'],
              ['voteAverage', 'DESC'],
              ['id', 'ASC']
            ]
          : [['createdAt', 'DESC'], ['id', 'ASC']],
      limit: size,
      offset: (current - 1) * size
    } as any)
    const total = Number(page.count) || 0
    const records = await this.buildItemCards(page.rows.map((r: any) => r.get({ plain: true })))
    return { records, total, current, size, pages: Math.ceil(total / size) }
  }

  /**
   * R3-item 条目版本列表（公开，0923 规范化条目实体版）：findItemByKey（32hex→按 id，否则按 groupKey）
   * 直查条目行，头元数据全从条目行取；边表 → 公开口径成员资源行。版本卡字段与旧实现对齐（ResourceCard 复用）。
   */
  async itemVersions(groupKey: string) {
    // 兜底组（无 item 资源）：单资源自成一版
    if (groupKey.startsWith('id-')) {
      const shareId = groupKey.slice(3)
      const rows = await this.shareRepo.findWorkShareRows({ ids: [shareId] }, 'hot')
      if (!rows.length) throw new BusinessError('作品不存在或暂无资源', 404)
      const r = rows[0]
      const meta = (r.tmdbMeta && typeof r.tmdbMeta === 'object' ? r.tmdbMeta : null) as any
      return {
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
          title: plain.title,
          platform: plain.platform,
          posterPath: meta?.posterPath ?? null,
          hasExtractCode: !!plain.extractCode,
          linkStatus: Number(plain.linkStatus),
          linkCheckedAt: plain.linkCheckedAt,
          viewCount: Number(plain.viewCount || 0),
          fileCount: plain.fileCountPath ?? null,
          totalSize: numOrNull(plain.totalSizePath),
          createdAt: plain.createdAt
        }))
      }
    }
    // 条目实体版：findItemByKey 直查条目行（groupKey 非法/条目隐藏都查不到，收敛为 404，
    // 无需旧 parseItemGroupKey 前置校验分支）
    const item = await shareItemService.findItemByKey(groupKey)
    if (!item) throw new BusinessError('作品不存在或暂无资源', 404)
    // 正常边（status=0）→ 公开口径成员资源行（findWorkShareRows 交集自然滤掉非公开边）；
    // 全组无公开成员 → 404（与旧口径一致，「暂无资源」字面语义）
    const edges = (await shareItemService.listEdgesByItemIds([item.id])).filter((e: any) => Number(e.status) === 0)
    const shareIds = [...new Set(edges.map((e: any) => String(e.shareId)))]
    const rows = shareIds.length ? await this.shareRepo.findWorkShareRows({ ids: shareIds }, 'hot') : []
    if (!rows.length) throw new BusinessError('作品不存在或暂无资源', 404)
    rows.sort((a, b) => this.itemRepComparator(a, b))

    return {
      // 头字段全从条目行取（规范化后不再组内挑卡）
      groupKey: item.groupKey,
      title: item.title,
      kind: item.kind,
      seasonNumber: Number(item.seasonNumber) > 0 ? Number(item.seasonNumber) : 0,
      externalSource: item.externalSource && item.externalSource !== 'none' ? item.externalSource : null,
      externalId: item.externalId || null,
      year: item.year ?? null,
      posterPath: item.posterPath ?? null,
      rating: numOrNull(item.voteAverage),
      overview: item.overview || null,
      versions: rows.map((plain) => ({
        id: String(plain.id),
        title: plain.title,
        platform: plain.platform,
        // 版本卡复用 ResourceCard：同条目同图（条目海报）
        posterPath: item.posterPath ?? null,
        hasExtractCode: !!plain.extractCode,
        linkStatus: Number(plain.linkStatus),
        linkCheckedAt: plain.linkCheckedAt,
        viewCount: Number(plain.viewCount || 0),
        fileCount: plain.fileCountPath ?? null,
        totalSize: numOrNull(plain.totalSizePath),
        createdAt: plain.createdAt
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
