/**
 * Share Repository
 *
 * Story: 1-3-repository-layer (Task 3)
 * 业务方法（搜刮 / 计数维护 / 自动下架）留 ShareService
 */

import { Op, literal, Sequelize } from 'sequelize'
import { BaseRepository } from './BaseRepository'
import Share from '@/schema/share/Share'
import ShareFilm from '@/schema/share/ShareFilm'
import ShareFilmMap from '@/schema/share/ShareFilmMap'
import { SHARE_STATUS, SHARE_SOURCE_TYPE, LINK_STATUS, NOT_FOUND_RETRY_MS } from '@/config/shareEnums'

/** R11 健康度原始统计（聚合行为与口径见 collectHealthStats） */
export interface ShareHealthRawStats {
  byPlatformRows: Array<{ platform: string; total: number; valid: number; hasTree: number; hasMeta: number }>
  statusRows: Array<{ linkStatus: number; c: number }>
  sourceRows: Array<{ sourceType: string; c: number }>
  extractCount: number
  tmdbMissing: number
  notFoundStale: number
  liveNoTree: number
}

export default class ShareRepository extends BaseRepository<Share> {
  constructor() {
    super(Share)
  }

  /** 按 where 查单条（service 下沉用：urlHash 预检查 / 分类校验等） */
  async findOneWhere(where: Record<string, any>): Promise<Share | null> {
    return this.model.findOne({ where } as any)
  }

  /** 按 where 更新（service 下沉用：tmdbMeta 快照写 / 定向修数），返回影响行数 */
  async updateWhere(data: Record<string, any>, where: Record<string, any>): Promise<number> {
    const [affected] = await this.model.update(data, { where } as any)
    return affected || 0
  }

  /** 查待 TMDB 富化的行（tmdbMeta 为空且非手动匹配，最新优先；批量富化扫表用） */
  async findNeedEnrichMeta(limit: number): Promise<Share[]> {
    // manualMatch=true 表示等人工处理，自动富化永不触碰——否则这些行占住 createdAt DESC
    // 队头，被 enrichShareLazy 逐条拒绝，触发 batchEnrich 连续失败早停（2026-09-10 实锤 54 条堵队）
    return this.model.findAll({
      where: { tmdbMeta: null, manualMatch: false } as any,
      limit,
      order: [['createdAt', 'DESC']]
    } as any)
  }

  // ========== R3/R5/R6/R7 公开口径查询（2026-09-10） ==========
  //
  // 公开口径约定（C 端浏览）：crawl 来源 + ONLINE 上架 + HAS_TREE 文件树门槛。
  // HAS_TREE 的 SQL/JSON 双判无 ORM 表达，以局部 literal 收敛在本仓储层，
  // Service 层只做业务编排不摸查询细节（backend-service-dev：Service 禁写 SQL）。

  /** 组装公开口径 where（rank/listWorks 等共用） */
  buildPublicScopeWhere(extra: Record<string | symbol, any> = {}) {
    // extra 自带 Op.and 时（如 listWorks 的业务筛选）保留合并，展开覆盖会丢业务条件
    const { [Op.and]: extraAnd, ...rest } = extra
    const where: Record<string | symbol, any> = {
      sourceType: SHARE_SOURCE_TYPE.CRAWL,
      status: SHARE_STATUS.ONLINE,
      // HAS_TREE 门槛：JSON 路径双判（SQL NULL 与 JSON null 都算无树，生成 json_unquote(...) != 'null'）
      fileTree: { tree: { [Op.ne]: null } },
      ...rest
    }
    if (extraAnd != null) {
      where[Op.and] = Array.isArray(extraAnd) ? extraAnd : [extraAnd]
    }
    return where
  }

  /** 公开口径行查询（listWorks/rank 等共用；order/limit 由调用方给定） */
  findPublicScopeRows(extra: Record<string | symbol, unknown> = {}, order: any[] = [['viewCount', 'DESC'], ['id', 'ASC']], limit?: number) {
    return this.model.findAll({
      where: this.buildPublicScopeWhere(extra),
      order,
      ...(limit != null ? { limit } : {})
    } as any)
  }

  // ========== works 驱动作品聚合（2026-09-15，瘦身投影） ==========
  //
  // 背景：aiReviewResult.works（每作品全量 TMDB 元数据）入库后，公开口径全行传输
  // 单请求可达数百 MB（3000+ 行 × 重 JSON，实测 listWorks 98s+ 超时）。
  // 作品归属判定只需要「tmdbId/季号数字数组 + 卡片元数据子集」——统一在本仓储层
  // 用 JSON 路径投影瘦身，Service 层不摸查询细节。

  /** 卡片用 tmdbMeta 子集投影（剥 overview/genres/backdrop 等展示无关重量字段） */
  private tmdbMetaCardProjection(): [any, string] {
    return [
      Sequelize.literal(
        `JSON_OBJECT('tmdbId', CAST(tmdbMeta->>'$.tmdbId' AS SIGNED), 'title', tmdbMeta->>'$.title', 'originalTitle', tmdbMeta->>'$.originalTitle', 'mediaType', tmdbMeta->>'$.mediaType', 'year', CAST(tmdbMeta->>'$.year' AS SIGNED), 'posterPath', tmdbMeta->>'$.posterPath', 'voteAverage', tmdbMeta->>'$.voteAverage')`
      ),
      'tmdbMetaCard'
    ]
  }

  /**
   * 作品聚合分组行（listWorks 专用）：手写 SQL 瘦身投影。
   * 背景：works 全量元数据入库后，Sequelize 全行/投影 findAll 实测 6~53s（远程库 + 重 JSON 行
   * 的模型装配开销），同 SQL 走 mysql2 直查 0.5~1.2s——分组只读字段无需模型实例，本方法直查平面行。
   * 过滤语义与 buildShareListWhere 对齐（keyword 双列 LIKE / platform / genre 白名单后传入 /
   * 年份区间 / ids=标签 AND 预解析结果），全部参数化绑定无注入面。
   */
  async findWorkGroupRows(
    filters: { keyword?: string; platform?: string; genre?: string; yearFrom?: number; yearTo?: number; ids?: string[] },
    order: 'hot' | 'createdAt' = 'hot'
  ) {
    const replacements: Record<string, unknown> = {}
    const conds: string[] = [
      'deletedAt IS NULL',
      "sourceType = 'crawl'",
      'status = 0',
      // HAS_TREE 双判：SQL NULL 与 JSON null 都算无树（与 buildPublicScopeWhere 语义一致）
      "JSON_TYPE(JSON_EXTRACT(fileTree, '$.tree')) IS NOT NULL",
      "JSON_TYPE(JSON_EXTRACT(fileTree, '$.tree')) <> 'NULL'"
    ]
    const keyword = filters.keyword?.trim()
    if (keyword) {
      // keyword 双列：中文标题 + TMDB 外文原名（与列表 keyword 口径一致）
      conds.push("(title LIKE :keyword OR JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.originalTitle')) LIKE :keyword)")
      replacements.keyword = `%${keyword}%`
    }
    if (filters.platform) {
      conds.push('platform = :platform')
      replacements.platform = filters.platform
    }
    if (filters.genre) {
      // genre 由 Service 层过 TMDB_GENRE_WHITELIST 白名单后传入，此处仅按数组整体文本匹配
      conds.push("JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.genres')) LIKE :genre")
      replacements.genre = `%"${filters.genre}"%`
    }
    const yearFrom = Math.floor(Number(filters.yearFrom))
    const yearTo = Math.floor(Number(filters.yearTo))
    if ((Number.isFinite(yearFrom) && yearFrom > 1900) || (Number.isFinite(yearTo) && yearTo > 1900)) {
      const yearConds: string[] = []
      if (Number.isFinite(yearFrom) && yearFrom > 1900) {
        yearConds.push("CAST(JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')) AS SIGNED) >= :yearFrom")
        replacements.yearFrom = yearFrom
      }
      if (Number.isFinite(yearTo) && yearTo > 1900) {
        yearConds.push("CAST(JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, '$.year')) AS SIGNED) <= :yearTo")
        replacements.yearTo = yearTo
      }
      conds.push(`(${yearConds.join(' AND ')})`)
    }
    if (filters.ids && filters.ids.length > 0) {
      conds.push('id IN (:ids)')
      replacements.ids = filters.ids
    }
    const orderBy = order === 'createdAt' ? 'createdAt DESC, id ASC' : 'viewCount DESC, id ASC'
    const sql = `
      SELECT id, title, platform, extractCode, linkStatus, linkCheckedAt, viewCount, createdAt,
        JSON_OBJECT(
          'tmdbId', CAST(tmdbMeta->>'$.tmdbId' AS SIGNED),
          'title', tmdbMeta->>'$.title',
          'originalTitle', tmdbMeta->>'$.originalTitle',
          'mediaType', tmdbMeta->>'$.mediaType',
          'year', CAST(tmdbMeta->>'$.year' AS SIGNED),
          'posterPath', tmdbMeta->>'$.posterPath',
          'voteAverage', tmdbMeta->>'$.voteAverage'
        ) AS tmdbMetaCard,
        JSON_EXTRACT(aiReviewResult, '$.works[*].tmdbId') AS workTmdbIds,
        JSON_EXTRACT(aiReviewResult, '$.works[*].seasonNumber') AS workSeasons,
        JSON_EXTRACT(fileTree, '$.fileCount') AS fileCountPath
      FROM share
      WHERE ${conds.join(' AND ')}
      ORDER BY ${orderBy}`
    const [rows] = await (this.model.sequelize as any).query(sql, { replacements, raw: true })
    return rows as Array<Record<string, any>>
  }

  /**
   * 作品聚合行（三级模型口径，5.6 读迁移）：share LEFT JOIN map/film 一把出。
   * 归属键 = 资源映射影片的 tmdbId（与 legacy「主绑定 ∪ works 清单」等价——影片行即由其拆解而来，
   * 见 FilmService.attachShareFilms）。作品维度筛选（keyword 原名/genre/year）不下推 SQL——
   * 多作品合集资源会被任一影片的 EXISTS 拉进不相干分组，必须在 Service 层分组后按组自身影片判定。
   * 平行行（一资源多影片）由 Service 层按资源聚合后分组。
   */
  async findWorkGroupRowsViaMap(
    filters: { keyword?: string; platform?: string; ids?: string[] },
    order: 'hot' | 'createdAt' = 'hot'
  ) {
    const replacements: Record<string, unknown> = {}
    const conds: string[] = [
      's.deletedAt IS NULL',
      "s.sourceType = 'crawl'",
      's.status = 0',
      // HAS_TREE 双判：SQL NULL 与 JSON null 都算无树（与 buildPublicScopeWhere 语义一致）
      "JSON_TYPE(JSON_EXTRACT(s.fileTree, '$.tree')) IS NOT NULL",
      "JSON_TYPE(JSON_EXTRACT(s.fileTree, '$.tree')) <> 'NULL'"
    ]
    if (filters.platform) {
      conds.push('s.platform = :platform')
      replacements.platform = filters.platform
    }
    if (filters.ids && filters.ids.length > 0) {
      conds.push('s.id IN (:ids)')
      replacements.ids = filters.ids
    }
    const orderBy = order === 'createdAt' ? 's.createdAt DESC, s.id ASC' : 's.viewCount DESC, s.id ASC'
    // 影片行确定性 tie-break：多作品资源的组插入顺序稳定（不依赖存储返回顺序）
    const sql = `
      SELECT s.id, s.title, s.platform, s.extractCode, s.linkStatus, s.linkCheckedAt, s.viewCount, s.createdAt,
        JSON_EXTRACT(s.fileTree, '$.fileCount') AS fileCountPath,
        f.id AS filmId, f.tmdbId AS filmTmdbId, f.seasonNumber AS filmSeason,
        f.title AS filmTitle, f.originalTitle AS filmOriginalTitle, f.genres AS filmGenres,
        f.posterPath AS filmPoster, f.year AS filmYear, f.voteAverage AS filmVote
      FROM share s
      LEFT JOIN share_film_map m ON m.shareId = s.id
      LEFT JOIN share_film f ON f.id = m.filmId AND f.deletedAt IS NULL
      WHERE ${conds.join(' AND ')}
      ORDER BY ${orderBy}, f.seasonNumber ASC, f.tmdbId ASC`
    const [rows] = await (this.model.sequelize as any).query(sql, { replacements, raw: true })
    return rows as Array<Record<string, any>>
  }

  /** 作品头元数据（三级模型口径）：该 tmdbId 的影片行（含季 0 整剧行），季升序 */
  async findWorkFilms(tmdbId: number) {
    const [rows] = await (this.model.sequelize as any).query(
      `SELECT tmdbId, seasonNumber, title, posterPath, year, voteAverage
       FROM share_film WHERE tmdbId = :tmdbId AND deletedAt IS NULL ORDER BY seasonNumber ASC`,
      { replacements: { tmdbId }, raw: true }
    )
    return rows as Array<{ tmdbId: number; seasonNumber: number; title: string; posterPath: string | null; year: number | null; voteAverage: number | null }>
  }

  /** P5-8.6：admin 详情页"包含作品"区数据 — 从 film/map 投影每资源的作品清单 */
  async findShareWorks(shareId: string): Promise<Array<{
    tmdbId: number
    mediaType: string
    seasonNumber: number
    title: string
    posterPath: string | null
    isPrimary: boolean
  }>> {
    const [rows] = await (this.model.sequelize as any).query(
      `SELECT f.tmdbId, f.mediaType, f.seasonNumber, f.title, f.posterPath, m.isPrimary
       FROM share_film_map m
       JOIN share_film f ON f.id = m.filmId
       WHERE m.shareId = :shareId
       ORDER BY m.isPrimary DESC, f.tmdbId ASC`,
      { replacements: { shareId }, raw: true }
    )
    return (rows as any[]).map((r) => ({
      tmdbId: Number(r.tmdbId),
      mediaType: r.mediaType,
      seasonNumber: Number(r.seasonNumber),
      title: r.title,
      posterPath: r.posterPath,
      isPrimary: Boolean(r.isPrimary)
    }))
  }

  /** 作品季覆盖（三级模型口径）：一批资源对该 tmdbId 的逐资源季覆盖（film.seasonNumber，≥1 才算季） */
  async findWorkSeasonCoverage(tmdbId: number, shareIds: string[]) {
    if (shareIds.length === 0) return [] as Array<{ shareId: string; seasonNumber: number }>
    const [rows] = await (this.model.sequelize as any).query(
      `SELECT m.shareId, f.seasonNumber
       FROM share_film_map m
       JOIN share_film f ON f.id = m.filmId AND f.deletedAt IS NULL
       WHERE f.tmdbId = :tmdbId AND m.shareId IN (:shareIds)`,
      { replacements: { tmdbId, shareIds }, raw: true }
    )
    return rows as Array<{ shareId: string; seasonNumber: number }>
  }

  /**
   * 作品版本行（workVersions 专用）：归属下推 SQL——
   * tmdbMeta 主绑定命中 OR works 清单 JSON_CONTAINS 命中，只传输成员行的 works 投影。
   * @param tmdbId 已由 Service 层校验为正整数
   */
  async findWorkVersionRows(tmdbId: number) {
    const idNum = Math.floor(tmdbId)
    return this.model.findAll({
      where: {
        ...this.buildPublicScopeWhere(),
        [Op.or]: [
          literal(`JSON_UNQUOTE(JSON_EXTRACT(\`share\`.\`tmdbMeta\`, '$.tmdbId')) = '${idNum}'`),
          literal(`JSON_CONTAINS(COALESCE(JSON_EXTRACT(\`share\`.\`aiReviewResult\`, '$.works[*].tmdbId'), JSON_ARRAY()), '${idNum}')`)
        ]
      },
      order: [['viewCount', 'DESC'], ['id', 'ASC']],
      attributes: this.workVersionProjection()
    } as any)
  }

  /**
   * 作品版本行（三级模型口径）：两段 ORM——film 行（同 tmdbId 各季）→ map 边 shareIds → IN 查询。
   * 灰度开关 THREE_MODEL_READ=map 时由 ShareService.workVersions 分流到本方法
   * （.docs/09-16/资源影片作品三级模型需求.md §8 P2，行为与 JSON 口径对齐，D2 季维度折叠）。
   */
  async findWorkVersionRowsViaMap(tmdbId: number) {
    const idNum = Math.floor(tmdbId)
    const films = await ShareFilm.findAll({ where: { tmdbId: idNum }, attributes: ['id'], paranoid: false })
    if (!films.length) return []
    const maps = await ShareFilmMap.findAll({ where: { filmId: films.map((f) => f.id) }, attributes: ['shareId'] })
    const shareIds = [...new Set(maps.map((m) => m.shareId))]
    if (!shareIds.length) return []
    return this.model.findAll({
      where: {
        ...this.buildPublicScopeWhere(),
        id: { [Op.in]: shareIds }
      },
      order: [['viewCount', 'DESC'], ['id', 'ASC']],
      attributes: this.workVersionProjectionViaMap()
    } as any)
  }

  /** workVersions 投影（两种口径共用）：works 清单 + 主绑定卡片 + 文件计数，剔除重列 */
  private workVersionProjection() {
    return {
      include: [
        [Sequelize.fn('JSON_EXTRACT', Sequelize.col('fileTree'), Sequelize.literal("'$.fileCount'")), 'fileCountPath'],
        [Sequelize.fn('JSON_EXTRACT', Sequelize.col('aiReviewResult'), Sequelize.literal("'$.works'")), 'worksList'],
        this.tmdbMetaCardProjection()
      ],
      exclude: ['fileTree', 'recoveryPages', 'url', 'urlHash', 'linkCheckReason', 'searchQuery', 'source', 'taskId', 'manualMatch']
    }
  }

  /** workVersions 投影（三级模型口径）：头元数据/季覆盖来自 film 行，不再携带两个 JSON 投影 */
  private workVersionProjectionViaMap() {
    return {
      include: [
        [Sequelize.fn('JSON_EXTRACT', Sequelize.col('fileTree'), Sequelize.literal("'$.fileCount'")), 'fileCountPath']
      ],
      exclude: ['fileTree', 'recoveryPages', 'url', 'urlHash', 'linkCheckReason', 'searchQuery', 'source', 'taskId', 'manualMatch', 'tmdbMeta', 'aiReviewResult']
    }
  }

  /** 二段查询：按资源 id 取 works 清单（作品聚合页元数据兜底，仅当前页 ≤20 行） */
  async findWorksListByIds(ids: string[]) {
    if (ids.length === 0) return [] as Array<{ id: string; worksList: any }>
    return this.model.findAll({
      where: { id: ids },
      attributes: ['id', [Sequelize.fn('JSON_EXTRACT', Sequelize.col('aiReviewResult'), Sequelize.literal("'$.works'")), 'worksList']]
    } as any)
  }

  /** stale 文件树批刷目标：活链 + probedAt 早于 before（可选平台过滤），旧树优先 */
  findStaleTreeRows(before: string, platform?: string, limit = 500) {
    return this.model.findAll({
      where: {
        linkStatus: LINK_STATUS.VALID,
        ...(platform ? { platform: platform.toUpperCase() } : {}),
        // Sequelize JSON 路径查询：probedAt < before（before 为 ISO 字符串，字典序=时间序）。
        // 比较已隐含 fileTree 非 NULL（SQL NULL 行 JSON 路径比较不命中），无需再判 fileTree IS NOT NULL
        'fileTree.probedAt': { [Op.lt]: before }
      },
      order: [['fileTree.probedAt', 'ASC']],
      limit
    } as any)
  }

  /**
   * 健康度缺口 where（collectHealthStats 计数与 findAbnormalPage 下钻共用，口径冻结一致）。
   * 「无树」= fileTree 整列 SQL NULL 或 tree 为 JSON null——JSON 路径 is null 会生成 `IS 'null'`
   * 对 SQL NULL 行漏值，必须 Op.or 双条件覆盖（实测 .temp/sequelize-json-path-demo 坑①）；
   * notFoundStale 阈值 NOT_FOUND_RETRY_MS 与 TmdbMetaService 重查策略同源，锚点用应用侧时钟
   */
  private buildGapWhere(type: 'tmdbMissing' | 'notFoundStale' | 'liveNoTree'): Record<string, any> {
    switch (type) {
      case 'tmdbMissing':
        return {
          sourceType: SHARE_SOURCE_TYPE.CRAWL,
          tmdbMeta: null,
          manualMatch: { [Op.or]: [false, null] }
        }
      case 'notFoundStale':
        return {
          sourceType: SHARE_SOURCE_TYPE.CRAWL,
          'tmdbMeta.notFound': true,
          'tmdbMeta.retrievedAt': { [Op.lt]: new Date(Date.now() - NOT_FOUND_RETRY_MS).toISOString() }
        }
      case 'liveNoTree':
        return {
          linkStatus: LINK_STATUS.VALID,
          [Op.or]: [{ fileTree: { [Op.is]: null } }, { 'fileTree.tree': 'null' }]
        }
    }
  }

  /** R6 搜索建议行：标题 LIKE，热度优先 */
  findSuggestRows(keyword: string, limit = 10) {
    return this.model.findAll({
      where: this.buildPublicScopeWhere({ title: { [Op.like]: `%${keyword}%` } }),
      order: [['viewCount', 'DESC'], ['id', 'ASC']],
      limit
    })
  }

  /** R3 作品版本行：同一 tmdbId 的全部在线资源（Sequelize JSON 路径查询） */
  findVersionsByTmdbId(tmdbId: number) {
    return this.model.findAll({
      where: this.buildPublicScopeWhere({ tmdbMeta: { tmdbId } }),
      order: [['viewCount', 'DESC'], ['id', 'ASC']]
    })
  }

  /** R1 换源候选：失效 + 有 tmdbId（脏标题/冷却在 Service 过滤） */
  findResupplyCandidates(limit = 200) {
    return this.model.findAll({
      where: {
        linkStatus: 2,
        sourceType: SHARE_SOURCE_TYPE.CRAWL,
        // Sequelize JSON 路径查询（嵌套对象写法，生成 json_unquote(json_extract(...)) != 'null'）
        tmdbMeta: { tmdbId: { [Op.ne]: null } }
      },
      order: [['linkCheckedAt', 'DESC']],
      limit
    })
  }

  /** R2 追更候选：活链剧集 + 有 tmdbId + 仅 TMDB 来源（轮询排序在 Service）。
   *  source 判定含 SQL NULL 语义（历史数据缺省视为 tmdb），JSON 路径 is null 对 SQL NULL 行
   *  会生成 `IS 'null'` 而漏行，ORM 无等价表达——以局部 literal 收敛在本仓储层兜底 */
  findTvFollowCandidates(limit = 300) {
    return this.model.findAll({
      where: {
        linkStatus: 1,
        sourceType: SHARE_SOURCE_TYPE.CRAWL,
        // Sequelize JSON 路径查询：tmdbMeta->'$.mediaType' = 'tv'
        tmdbMeta: { mediaType: 'tv', tmdbId: { [Op.ne]: null } },
        [Op.and]: [
          literal(`(JSON_EXTRACT(tmdbMeta, '$.source') IS NULL OR JSON_EXTRACT(tmdbMeta, '$.source') = 'tmdb')`)
        ]
      },
      order: [['updatedAt', 'DESC']],
      limit
    })
  }

  /** 按 ID 集合查未软删行（管理端多选批量富化用） */
  async findWhereIn(ids: string[]): Promise<Share[]> {
    return this.model.findAll({ where: { id: ids, deletedAt: null } as any })
  }

  /** C 端落地页统计：上架总数 / 覆盖平台数 / 已匹配影视条目数（paranoid 自动滤软删） */
  async stats(): Promise<{ totalShares: number; platformCount: number; movieCount: number }> {
    const where = { status: SHARE_STATUS.ONLINE }
    const [totalShares, platformCount, movieCount] = await Promise.all([
      this.model.count({ where } as any),
      this.model.count({ where, distinct: true, col: 'platform' } as any),
      this.model.count({ where: { ...where, tmdbMeta: { [Op.not]: null } } } as any)
    ])
    return {
      totalShares: Number(totalShares),
      platformCount: Number(platformCount),
      movieCount: Number(movieCount)
    }
  }

  /** SEO sitemap 资源清单：爬取 + 上架 + 非失效（死链不进 sitemap），热度优先 */
  async listSitemapShares(limit = 5000): Promise<Array<{ id: string; updatedAt: Date | null }>> {
    return this.model.findAll({
      attributes: ['id', 'updatedAt'],
      where: {
        sourceType: SHARE_SOURCE_TYPE.CRAWL,
        status: SHARE_STATUS.ONLINE,
        linkStatus: { [Op.ne]: LINK_STATUS.INVALID }
      },
      order: [['viewCount', 'DESC']],
      limit,
      raw: true
    } as any)
  }

  /**
   * R11 健康度原始统计（ShareHealthService.collectMetrics 的数据访问部分，指标组装留在 Service）。
   * SUM(CASE WHEN…) 条件计数是 ORM 无抽象的聚合场景，fn/literal 收敛在本仓储层（合规逃生舱）；
   * paranoid 自动滤软删，替代原 5 条原生 SQL 手写的 deletedAt IS NULL。
   * 口径冻结：.docs/09-10/攒点工具需求开发文档.md §3.1
   */
  async collectHealthStats(): Promise<ShareHealthRawStats> {
    const HAS_TREE_COND = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL)`

    const [byPlatformRows, statusRows, sourceRows, extractCount, tmdbMissing, notFoundStale, liveNoTree] =
      await Promise.all([
        this.model.findAll({
          attributes: [
            'platform',
            [Sequelize.fn('COUNT', Sequelize.col('*')), 'total'],
            [Sequelize.fn('SUM', Sequelize.literal('CASE WHEN linkStatus = 1 THEN 1 ELSE 0 END')), 'valid'],
            [Sequelize.fn('SUM', Sequelize.literal(`CASE WHEN ${HAS_TREE_COND} THEN 1 ELSE 0 END`)), 'hasTree'],
            [Sequelize.fn('SUM', Sequelize.literal('CASE WHEN tmdbMeta IS NOT NULL THEN 1 ELSE 0 END')), 'hasMeta']
          ],
          group: ['platform'],
          order: [[Sequelize.literal('total'), 'DESC']],
          raw: true
        } as any),
        this.model.findAll({
          attributes: ['linkStatus', [Sequelize.fn('COUNT', Sequelize.col('*')), 'c']],
          group: ['linkStatus'],
          raw: true
        } as any),
        this.model.findAll({
          attributes: ['sourceType', [Sequelize.fn('COUNT', Sequelize.col('*')), 'c']],
          group: ['sourceType'],
          raw: true
        } as any),
        // extractCode != '' 对 NULL 行不命中（三值逻辑），等价原 SQL 的 IS NOT NULL AND != ''
        this.model.count({ where: { extractCode: { [Op.ne]: '' } } } as any),
        this.model.count({ where: this.buildGapWhere('tmdbMissing') } as any),
        this.model.count({ where: this.buildGapWhere('notFoundStale') } as any),
        this.model.count({ where: this.buildGapWhere('liveNoTree') } as any)
      ])

    return {
      byPlatformRows: (byPlatformRows as any[]).map(r => ({
        platform: String(r.platform),
        total: Number(r.total),
        valid: Number(r.valid),
        hasTree: Number(r.hasTree),
        hasMeta: Number(r.hasMeta)
      })),
      statusRows: (statusRows as any[]).map(r => ({ linkStatus: Number(r.linkStatus), c: Number(r.c) })),
      sourceRows: (sourceRows as any[]).map(r => ({ sourceType: String(r.sourceType), c: Number(r.c) })),
      extractCount: Number(extractCount),
      tmdbMissing: Number(tmdbMissing),
      notFoundStale: Number(notFoundStale),
      liveNoTree: Number(liveNoTree)
    }
  }

  /**
   * R11 异常资源分页（健康度缺口下钻，口径与 ShareHealthService.collectMetrics 冻结一致）。
   * abnormalType: invalid=失效 / error=检测异常 / unchecked=未检测 / liveNoTree=活链无树 /
   * tmdbMissing=TMDB缺失 / notFoundStale=notFound超期
   */
  findAbnormalPage(
    abnormalType: string,
    page: { current: number; size: number },
    extra: { platform?: string; keyword?: string } = {}
  ) {
    const andConditions: any[] = []
    if (extra.platform) andConditions.push({ platform: extra.platform })
    if (extra.keyword) andConditions.push({ title: { [Op.like]: `%${extra.keyword}%` } })

    switch (abnormalType) {
      case 'invalid':
        andConditions.push({ linkStatus: 2 })
        break
      case 'error':
        andConditions.push({ linkStatus: 3 })
        break
      case 'unchecked':
        andConditions.push({ linkStatus: 0 })
        break
      case 'liveNoTree':
        andConditions.push(this.buildGapWhere('liveNoTree'))
        break
      case 'tmdbMissing':
        andConditions.push(this.buildGapWhere('tmdbMissing'))
        break
      case 'notFoundStale':
        andConditions.push(this.buildGapWhere('notFoundStale'))
        break
      default:
        throw new Error(`未知异常类型: ${abnormalType}`)
    }

    const where = andConditions.length === 1 ? andConditions[0] : { [Op.and]: andConditions }
    return this.model.findAndCountAll({
      where,
      order: [['updatedAt', 'DESC']],
      offset: (page.current - 1) * page.size,
      limit: page.size
    })
  }
}
