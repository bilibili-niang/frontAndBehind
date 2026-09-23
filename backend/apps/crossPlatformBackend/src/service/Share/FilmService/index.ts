/**
 * FilmService - 三级模型（作品/影片/资源）核心服务
 *
 * 需求：.docs/09-16/资源影片作品三级模型需求.md §7.3 / §8 P1
 * 职责：
 *   1. attachShareFilms —— 运行时挂接：把一条 share 的 tmdbMeta（主绑定）+ works（内容清单）
 *      拆解为 share_film 行与 share_film_map 边（与影子迁移同语义；爬取入库/审查后调用）
 *   2. syncSeriesFromCollections —— 系列归组：对未归组的 movie 影片拉 TMDB 详情
 *      belongs_to_collection → 自动建/更 share_series（D6：合集 1:1 自动建）→ 挂 film.seriesId
 *   3. refreshFilmMeta —— 影片元数据单一事实来源刷新（只 UPDATE share_film）
 *
 * 写入边界（§7.3）：本服务由爬取管线/定时任务/管理员操作调用；
 * 审查引擎不调用（works 只写 aiReviewResult 原列）。
 */
import { Op } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'
import ShareFilm, { type FilmMediaType } from '@/schema/share/ShareFilm'
import ShareFilmMap from '@/schema/share/ShareFilmMap'
import ShareSeries from '@/schema/share/ShareSeries'
import Share from '@/schema/share/Share'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { BusinessError } from '@/utils'
import { info as logInfo, warn as logWarn } from '@/config/log4j'

/** works 项（审查产物）的最小结构（与 enrich.ts 富化后形态对齐；M2 扩展非影视 kind 透传） */
interface WorkItem {
  title: string
  tmdbId?: number
  mediaType?: 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other'
  seasonNumber?: number | null
  originalTitle?: string | null
  releaseDate?: string | null
  year?: number | null
  posterPath?: string | null
  backdropPath?: string | null
  overview?: string | null
  voteAverage?: number | null
  genres?: string[] | null
  source?: string
  evidence?: string | null
  /** 文件树体量摘要（非影视纯文本展示用，落 extraMeta） */
  sizeHint?: string | null
  /** 内容类型判定来源（rule/llm/领域 API；空=存量影视路径） */
  contentTypeSource?: string | null
  /** 内容类型判定置信度 0~1 */
  contentConfidence?: number | null
  /** 领域差异元数据（sizeHint/authors/volumeId 等，enrich 产出时直接透传） */
  extraMeta?: Record<string, unknown> | null
}

/** film mediaType 白名单（与 FilmMediaType 枚举对齐；白名单外落 other，不再强制 movie）。
 *  唯一事实源：enrich.ts 等消费方从这里 import（0923 步骤4 冗杂清理——双份定义合并） */
export const FILM_MEDIA_TYPES = new Set<FilmMediaType>(['movie', 'tv', 'game', 'book', 'comic', 'software', 'course', 'music', 'other'])

/** M5-3 伪 ID 收窄：这些域必须有正外部 ID，未命中（tid≤0）不建边（垃圾占位边的主要来源） */
const POSITIVE_ID_KINDS = new Set(['movie', 'tv', 'game'])

/** kind 安全透传（AI 资源类型清洗 M2：非影视按真实枚举建行，不再伪造 movie） */
export function normalizeMediaType(kind: unknown): FilmMediaType {
  const k = String(kind ?? '')
  return FILM_MEDIA_TYPES.has(k as FilmMediaType) ? (k as FilmMediaType) : 'other'
}

/** 站内伪影片 id 发号器（负数递减；进程内单调，重启后由 DB 最小值兜底） */
let pseudoSeed: number | null = null
async function nextPseudoId(): Promise<number> {
  if (pseudoSeed === null) {
    const min = (await ShareFilm.min('tmdbId', { where: { tmdbId: { [Op.lt]: 0 } } })) as number | null
    pseudoSeed = min != null ? Number(min) : 0
  }
  pseudoSeed -= 1
  return pseudoSeed
}

/** find-or-create 影片；返回 filmId。已存在时仅补 null 元数据字段（与影子迁移同策略） */
async function findOrCreateFilm(item: {
  tmdbId: number
  mediaType: 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other'
  seasonNumber: number
  title: string
  originalTitle?: string | null
  releaseDate?: string | null
  year?: number | null
  posterPath?: string | null
  backdropPath?: string | null
  overview?: string | null
  voteAverage?: number | null
  genres?: string[] | null
  collectionId?: number | null
  collectionName?: string | null
  source?: string
  contentTypeSource?: string | null
  contentConfidence?: number | null
  extraMeta?: Record<string, unknown> | null
}): Promise<string> {
  const existing = await ShareFilm.findOne({
    where: { tmdbId: item.tmdbId, mediaType: item.mediaType, seasonNumber: item.seasonNumber },
    paranoid: false
  })
  if (existing) {
    // 只补空缺，不覆盖（管理员手动绑定的元数据优先）
    const fills: Record<string, unknown> = {}
    if (!existing.title && item.title) fills.title = item.title
    if (existing.originalTitle === null && item.originalTitle) fills.originalTitle = item.originalTitle
    if (existing.posterPath === null && item.posterPath) fills.posterPath = item.posterPath
    if (existing.voteAverage === null && item.voteAverage != null) fills.voteAverage = item.voteAverage
    if (existing.overview === null && item.overview) fills.overview = item.overview
    if ((existing.genres === null || (existing.genres ?? []).length === 0) && item.genres?.length) fills.genres = item.genres
    if (existing.collectionId === null && item.collectionId != null) {
      fills.collectionId = item.collectionId
      fills.collectionName = item.collectionName ?? null
    }
    if (Object.keys(fills).length) await existing.update(fills)
    if (existing.deletedAt !== null) await existing.restore()
    return existing.id
  }
  const film = await ShareFilm.create({
    ...item,
    genres: item.genres ?? null
  } as any)
  return film.id
}

export default class FilmService {
  protected readonly logTag = '[FilmService]'

  // ==================== P2 读路径（系列页/归属查询；灰度期与 JSON 口径并存）====================

  /**
   * 系列列表（作品卡：影片数/版本数汇总）。
   * 默认只回上架系列（公开口径）；管理端传 includeOfflined 放开——
   * 否则已下架系列在管理端也不可见、无法从界面恢复（2026-09-17 修复）。
   */
  async listSeries(params: { current: number; size: number; keyword?: string; includeOfflined?: boolean }): Promise<{
    records: Array<Record<string, unknown>>
    total: number
    current: number
    size: number
    pages: number
  }> {
    const where: Record<string, unknown> = {}
    if (!params.includeOfflined) {
      where.status = 0
    }
    if (params.keyword) {
      where.name = { [Op.like]: `%${params.keyword}%` }
    }
    const { rows, count } = await ShareSeries.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: params.size,
      offset: (params.current - 1) * params.size,
      paranoid: true
    })
    // 汇总影片数/版本数：取本页系列的影片行，内存聚合（film 行轻量投影）
    const ids = rows.map((r) => r.id)
    const filmRows = ids.length
      ? await ShareFilm.findAll({ where: { seriesId: ids }, attributes: ['seriesId', 'onlineVersionCount'], paranoid: true })
      : []
    const statMap = new Map<string, { filmCount: number; versionCount: number }>()
    for (const f of filmRows) {
      const s = statMap.get(f.seriesId as string) ?? { filmCount: 0, versionCount: 0 }
      s.filmCount += 1
      s.versionCount += f.onlineVersionCount ?? 0
      statMap.set(f.seriesId as string, s)
    }
    return {
      records: rows.map((r) => {
        const s = statMap.get(r.id)
        return {
          id: r.id,
          name: r.name,
          poster: r.poster,
          backdrop: r.backdrop,
          collectionId: r.collectionId,
          collectionName: r.collectionName,
          source: r.source,
          status: r.status,
          filmCount: s?.filmCount ?? 0,
          versionCount: s?.versionCount ?? 0
        }
      }),
      total: count,
      current: params.current,
      size: params.size,
      pages: Math.ceil(count / params.size)
    }
  }

  /** 系列详情：影片清单（season 维度折叠展示：同 tmdbId 的季行归并为一个影片卡）；公开口径下架系列不可见 */
  async getSeriesDetail(seriesId: string): Promise<Record<string, unknown> | null> {
    const series = await ShareSeries.findByPk(seriesId)
    if (!series || series.status !== 0) return null
    const filmRows = await ShareFilm.findAll({
      where: { seriesId },
      attributes: ['id', 'tmdbId', 'mediaType', 'seasonNumber', 'title', 'posterPath', 'year', 'voteAverage', 'onlineVersionCount'],
      order: [['year', 'ASC'], ['seasonNumber', 'ASC']],
      paranoid: true
    })
    const films = filmRows.map((f) => f.get({ plain: true }))
    // 同 tmdbId 折叠（tv 季行合并：seasons 聚合，版本数取 max 季行口径近似）
    const grouped = new Map<number, Record<string, any>>()
    for (const f of films) {
      const g = grouped.get(f.tmdbId)
      if (g) {
        g.seasons.push(f.seasonNumber)
        g.onlineVersionCount = Math.max(g.onlineVersionCount, f.onlineVersionCount)
      } else {
        grouped.set(f.tmdbId, { ...f, seasons: [f.seasonNumber] })
      }
    }
    return {
      id: series.id,
      name: series.name,
      overview: series.overview,
      poster: series.poster,
      backdrop: series.backdrop,
      collectionId: series.collectionId,
      collectionName: series.collectionName,
      source: series.source,
      films: [...grouped.values()]
    }
  }

  /** 影片归属系列（影片页「属于作品」入口；按 tmdbId 查任一 film 行的 seriesId） */
  async getSeriesByFilm(tmdbId: number): Promise<{ seriesId: string; name: string } | null> {
    const film = await ShareFilm.findOne({ where: { tmdbId, seriesId: { [Op.ne]: null } } })
    if (!film?.seriesId) return null
    const series = await ShareSeries.findByPk(film.seriesId)
    return series ? { seriesId: series.id, name: series.name } : null
  }

  // ==================== P3 管理端归组（admin roleMust）====================

  /**
   * 新建系列（管理员手工建 / 自动归组任务也走此入口；幂等按 name 查重复用）。
   * collectionId 可空：人工创建时仅给 name，标记 source='manual' 由管理员后续挂合集或挂影片。
   */
  async createSeries(input: {
    name: string
    overview?: string | null
    poster?: string | null
    backdrop?: string | null
    collectionId?: number | null
  }): Promise<{ created: boolean; series: { id: string; name: string } }> {
    const name = String(input.name || '').trim()
    if (!name) throw new BusinessError('系列名不能为空', 400)
    const existing = await ShareSeries.findOne({ where: { name } })
    if (existing) return { created: false, series: { id: existing.id, name: existing.name } }
    const series = await ShareSeries.create({
      name,
      overview: input.overview ?? null,
      poster: input.poster ?? null,
      backdrop: input.backdrop ?? null,
      collectionId: input.collectionId ?? null,
      source: 'manual',
      status: 0
    } as any)
    return { created: true, series: { id: series.id, name: series.name } }
  }

  /** 挂载/解除电影的 seriesId；null 解除；幂等 */
  async assignFilmToSeries(filmId: string, seriesId: string | null): Promise<void> {
    const film = await ShareFilm.findByPk(filmId, { paranoid: false })
    if (!film) throw new BusinessError('影片不存在', 404)
    if (seriesId) {
      const series = await ShareSeries.findByPk(seriesId)
      if (!series) throw new BusinessError('系列不存在', 404)
    }
    await film.update({ seriesId })
  }

  /**
   * 后台设置系列运营状态（2026-09-17）：0=上架 / 1=已下架。
   * 此前 status 无任何写路径——下架系列在公开/管理端列表同时消失且无法恢复；
   * 管理端列表经 includeOfflined 放开后，由本方法承担下架/恢复的唯一入口。
   */
  async setSeriesStatus(id: string, status: number): Promise<void> {
    if (status !== 0 && status !== 1) throw new BusinessError('status 仅允许 0（上架）/ 1（下架）', 400)
    const series = await ShareSeries.findByPk(id, { paranoid: false })
    if (!series) throw new BusinessError('系列不存在', 404)
    await (series as any).update({ status })
  }

  /** 合并系列：将 src 一并入 dst，src 软删（PARANOID）
   *  - 所有 src 下影片 seriesId 改为 dst
   *  - dst.collectionId 缺失时继承 src 的（单值 1:1 语义，不做数组合并）
   *  - dst.name 取目标（不重命名）
   */
  async mergeSeries(srcId: string, dstId: string): Promise<void> {
    if (srcId === dstId) throw new BusinessError('不能合并到自身', 400)
    const src = await ShareSeries.findByPk(srcId)
    const dst = await ShareSeries.findByPk(dstId)
    if (!src || !dst) throw new BusinessError('系列不存在', 404)
    // 影片迁移
    await ShareFilm.update({ seriesId: dstId }, { where: { seriesId: srcId } })
    // 合集 id：dst 缺失才继承 src（单值语义）；合并后视为人工
    await dst.update({
      collectionId: dst.collectionId ?? src.collectionId,
      collectionName: dst.collectionName ?? src.collectionName,
      source: 'manual'
    })
    // 软删源
    await src.destroy()
  }

  /**
   * 运行时挂接：一条 share 的主绑定 + works → film 行 + map 边。
   * 幂等：同 (shareId, filmId) 边已存在则跳过；主绑定边变化时收敛（旧的降级，新的升级）。
   * 现有数据不清除（资源内容只增不减的爬取语义；审查纠正走管理员重绑流程）。
   */
  async attachShareFilms(shareId: string, meta: TmdbMetaColumn | null, works: WorkItem[]): Promise<void> {
    try {
      const edges = new Map<string, { filmId: string; isPrimary: boolean; evidence: Record<string, unknown> | null }>()

      // ① 主绑定（tmdbId>0 且非 notFound）→ 整剧/整部行（season 0）
      if (meta && Number(meta.tmdbId) > 0 && !meta.notFound) {
        const filmId = await findOrCreateFilm({
          tmdbId: Number(meta.tmdbId),
          mediaType: meta.mediaType || 'movie',
          seasonNumber: 0,
          title: meta.title,
          originalTitle: meta.originalTitle ?? null,
          releaseDate: meta.releaseDate ?? null,
          year: meta.year ?? null,
          posterPath: meta.posterPath ?? null,
          backdropPath: meta.backdropPath ?? null,
          overview: meta.overview ?? null,
          voteAverage: meta.voteAverage ?? null,
          genres: meta.genres ?? null,
          collectionId: meta.collectionId ?? null,
          collectionName: meta.collectionName ?? null,
          source: meta.source || 'tmdb'
        })
        edges.set(filmId, { filmId, isPrimary: true, evidence: null })
      }

      // ② works 项（tid=0 → 站内伪影片负数 id；M2 非影视项按真实 kind 建行，不再伪造 movie）
      // M5-3 收窄：movie/tv/game 必须携带正外部 ID（TMDB/RAWG 命中）——未命中的不再发伪 ID 占位
      //（历史低置信垃圾边的主要来源）；伪 ID 仅留给非影视域的纯文本展示行
      for (const w of works) {
        if (!w?.title) continue
        let tid = Number(w.tmdbId) || 0
        if (tid <= 0) {
          if (POSITIVE_ID_KINDS.has(normalizeMediaType(w.mediaType))) continue
          tid = await nextPseudoId()
        }
        const filmId = await findOrCreateFilm({
          tmdbId: tid,
          mediaType: normalizeMediaType(w.mediaType),
          seasonNumber: Number(w.seasonNumber) > 0 ? Number(w.seasonNumber) : 0,
          title: w.title,
          originalTitle: w.originalTitle ?? null,
          releaseDate: w.releaseDate ?? null,
          year: w.year ?? null,
          posterPath: w.posterPath ?? null,
          backdropPath: w.backdropPath ?? null,
          overview: w.overview ?? null,
          voteAverage: w.voteAverage ?? null,
          genres: Array.isArray(w.genres) ? w.genres : null,
          source: w.source || 'tmdb',
          contentTypeSource: w.contentTypeSource ?? null,
          contentConfidence: w.contentConfidence ?? null,
          // 领域差异信息走 extraMeta：enrich 产出（含 authors/volumeId/sizeHint）直接透传，否则按 sizeHint 组装
          extraMeta: w.extraMeta ?? (w.sizeHint ? { sizeHint: w.sizeHint } : null)
        })
        const existing = edges.get(filmId)
        if (existing) {
          // 与主绑定同 film：合一条边（isPrimary 保持，evidence 取 works 的）
          existing.evidence = w.evidence ? { paths: [String(w.evidence)] } : existing.evidence
        } else {
          edges.set(filmId, { filmId, isPrimary: false, evidence: w.evidence ? { paths: [String(w.evidence)] } : null })
        }
      }

      // 落边：findOrCreate 幂等；主绑定语义收敛（旧 works 边升级 isPrimary）
      for (const edge of edges.values()) {
        const [mapRow, created] = await ShareFilmMap.findOrCreate({
          where: { shareId, filmId: edge.filmId },
          defaults: {
            id: uuidv4().replace(/-/g, ''),
            shareId,
            filmId: edge.filmId,
            isPrimary: edge.isPrimary,
            evidence: edge.evidence
          } as any
        })
        if (!created && edge.isPrimary && !mapRow.isPrimary) {
          await mapRow.update({ isPrimary: true, evidence: edge.evidence ?? mapRow.evidence })
        }
      }

      // 冗余计数刷新（在线边数）
      await this.refreshOnlineCount([...edges.keys()])
    } catch (e) {
      // fire-and-forget 调用方约定：挂接失败不阻塞主流程，记录即可
      logWarn(`${this.logTag} attachShareFilms 失败 shareId=${shareId}`, { error: (e as Error).message })
    }
  }

  /** 刷新指定 film 的在线版本数（share 在线 = paranoid 默认口径 + status=0）；逐影片两段 ORM 查询（挂接为低频路径） */
  async refreshOnlineCount(filmIds: string[]): Promise<void> {
    for (const filmId of filmIds) {
      const maps = await ShareFilmMap.findAll({ where: { filmId }, attributes: ['shareId'] })
      if (!maps.length) continue
      const online = await Share.count({ where: { id: maps.map((m) => m.shareId), status: 0 } })
      await ShareFilm.update({ onlineVersionCount: online }, { where: { id: filmId } })
    }
  }

  /**
   * 解除 share 的主绑定边（unbind 用）。
   * P5-8.1：与 attachShareFilms 配对；硬删 isPrimary=true 的边（ShareFilmMap paranoid:false），
   * works 边（从 attachShareFilms 派生）保留。fire-and-forget：失败仅 logWarn，不抛出。
   */
  async detachSharePrimaryEdge(shareId: string): Promise<void> {
    try {
      const rows = await ShareFilmMap.findAll({
        where: { shareId, isPrimary: true },
        attributes: ['filmId']
      })
      if (!rows.length) return
      const filmIds = rows.map((r) => r.filmId)
      await ShareFilmMap.destroy({ where: { shareId, isPrimary: true } })
      await this.refreshOnlineCount(filmIds)
      logInfo(`${this.logTag} 解除主绑定边 shareId=${shareId} 删除=${rows.length} 条`)
    } catch (e) {
      logWarn(`${this.logTag} detachSharePrimaryEdge 失败 shareId=${shareId}`, { error: (e as Error).message })
    }
  }

  /**
   * 系列归组（D6 修订：TMDB collection 1:1 建系列）。
   * 对未归组的 TMDB 影片（movie 主行 + tv 整剧行）逐个拉详情：belongs_to_collection 有值 →
   * 按 collectionId 单值 find-or-create series（1:1，一个合集一个系列）→ 挂 film.seriesId，
   * 并把 collectionId/collectionName 回填到该 (tmdbId, mediaType) 的所有行（季行继承整剧行）。
   * 人工系列（source=manual）不被覆盖：film.seriesId 已有值即跳过。
   * @param limit 单次处理上限（默认 50，TMDB 限流友好）
   */
  async syncSeriesFromCollections(limit = 50): Promise<{ scanned: number; grouped: number; seriesCreated: number; noCollection: number; failed: number }> {
    const result = { scanned: 0, grouped: 0, seriesCreated: 0, noCollection: 0, failed: 0 }
    const films = await ShareFilm.findAll({
      where: { seriesId: null, tmdbId: { [Op.gt]: 0 }, seasonNumber: 0 },
      limit,
      order: [['onlineVersionCount', 'DESC']] // 高价值影片优先归组
    })

    for (const film of films) {
      result.scanned += 1
      try {
        const isTv = film.mediaType === 'tv'
        const detail = await tmdbMetaService.tmdbGet(`/3/${isTv ? 'tv' : 'movie'}/${film.tmdbId}`, { language: 'zh-CN' }) as {
          belongs_to_collection?: { id: number; name: string; poster_path?: string | null; backdrop_path?: string | null; overview?: string } | null
        }
        const collection = detail.belongs_to_collection
        if (!collection?.id) {
          result.noCollection += 1
          continue
        }
        // 1:1：同 collectionId 直接复用既有系列（唯一索引查询，量级小）
        let series = await ShareSeries.findOne({ where: { collectionId: collection.id }, paranoid: true })
        if (!series) {
          series = await ShareSeries.create({
            name: collection.name.replace(/\s*合集\s*$/, '') || collection.name,
            overview: (detail as { overview?: string }).overview ?? null,
            poster: collection.poster_path ?? null,
            backdrop: collection.backdrop_path ?? null,
            collectionId: collection.id,
            collectionName: collection.name ?? null,
            source: 'tmdb',
            status: 0
          } as any)
          result.seriesCreated += 1
        }
        await film.update({ seriesId: series.id })
        // 同 (tmdbId, mediaType) 扩展：所有行（含季行）继承 collectionId/collectionName
        await ShareFilm.update(
          { collectionId: collection.id, collectionName: collection.name ?? null },
          { where: { tmdbId: film.tmdbId, mediaType: film.mediaType, collectionId: null } }
        )
        result.grouped += 1
      } catch (e) {
        result.failed += 1
        logWarn(`${this.logTag} 系列归组失败 film=${film.id} tid=${film.tmdbId}`, { error: (e as Error).message })
      }
    }
    logInfo(`${this.logTag} 系列归组完成`, result)
    return result
  }

  /**
   * 影片元数据刷新（G3 单一事实来源）：按 tmdbId 重拉详情，只 UPDATE share_film。
   * 同 tmdbId 的 tv 多季行共享一次详情（季行只补 season 无关字段）。
   */
  async refreshFilmMeta(tmdbIds: number[]): Promise<{ refreshed: number; failed: number }> {
    const result = { refreshed: 0, failed: 0 }
    for (const tid of tmdbIds) {
      const films = await ShareFilm.findAll({ where: { tmdbId: tid } })
      if (!films.length) continue
      const mediaType = films[0].mediaType === 'tv' ? 'tv' : 'movie'
      try {
        const detail = await tmdbMetaService.tmdbGet(`/3/${mediaType}/${tid}`, { language: 'zh-CN' }) as Record<string, any>
        const releaseDate = detail.release_date || detail.first_air_date || null
        // P4：belongs_to_collection movie+tv 都会返回，落 collectionId/collectionName（季行继承）
        const collection = detail.belongs_to_collection as { id: number; name: string } | null | undefined
        const collectionId = collection?.id ?? null
        const collectionName = collection?.name ?? null
        for (const film of films) {
          await film.update({
            title: detail.title || detail.name || film.title,
            originalTitle: detail.original_title || detail.original_name || film.originalTitle,
            releaseDate: film.seasonNumber === 0 ? releaseDate : film.releaseDate,
            year: film.seasonNumber === 0 && releaseDate ? Number(releaseDate.slice(0, 4)) : film.year,
            posterPath: detail.poster_path ?? film.posterPath,
            backdropPath: detail.backdrop_path ?? film.backdropPath,
            overview: detail.overview || film.overview,
            voteAverage: detail.vote_average ?? film.voteAverage,
            genres: Array.isArray(detail.genres) ? detail.genres.map((g: { name: string }) => g.name) : film.genres,
            collectionId: collectionId ?? film.collectionId,
            collectionName: collectionName ?? film.collectionName
          })
        }
        result.refreshed += 1
      } catch (e) {
        result.failed += 1
        logWarn(`${this.logTag} 元数据刷新失败 tid=${tid}`, { error: (e as Error).message })
      }
    }
    return result
  }
}

export const filmService = new FilmService()
