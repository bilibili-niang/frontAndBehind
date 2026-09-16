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
import { Op, QueryTypes } from 'sequelize'
import sequelize from '@/config/db'
import ShareFilm from '@/schema/share/ShareFilm'
import ShareFilmMap from '@/schema/share/ShareFilmMap'
import ShareSeries from '@/schema/share/ShareSeries'
import Share from '@/schema/share/Share'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { info as logInfo, warn as logWarn } from '@/config/log4j'

/** works 项（审查产物）的最小结构（与 CodeReview/works.ts 富化后形态对齐） */
interface WorkItem {
  title: string
  tmdbId?: number
  mediaType?: 'movie' | 'tv' | 'game'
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
}

/** 站内伪影片 id 发号器（负数递减；进程内单调，重启后由 DB 最小值兜底） */
let pseudoSeed: number | null = null
async function nextPseudoId(): Promise<number> {
  if (pseudoSeed === null) {
    const [row] = await sequelize.query(
      'SELECT COALESCE(MIN(tmdbId), 0) - 1 AS next FROM share_film WHERE tmdbId < 0',
      { type: QueryTypes.SELECT }
    ) as [{ next: number }, unknown]
    pseudoSeed = Number(row?.next ?? -1)
  }
  pseudoSeed -= 1
  return pseudoSeed
}

/** find-or-create 影片；返回 filmId。已存在时仅补 null 元数据字段（与影子迁移同策略） */
async function findOrCreateFilm(item: {
  tmdbId: number
  mediaType: 'movie' | 'tv' | 'game'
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
  source?: string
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
          source: meta.source || 'tmdb'
        })
        edges.set(filmId, { filmId, isPrimary: true, evidence: null })
      }

      // ② works 项（tid=0 → 站内伪影片负数 id）
      for (const w of works) {
        if (!w?.title) continue
        let tid = Number(w.tmdbId) || 0
        if (tid <= 0) tid = await nextPseudoId()
        const filmId = await findOrCreateFilm({
          tmdbId: tid,
          mediaType: w.mediaType === 'tv' ? 'tv' : w.mediaType === 'game' ? 'game' : 'movie',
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
          source: w.source || 'tmdb'
        })
        const existing = edges.get(filmId)
        if (existing) {
          // 与主绑定同 film：合一条边（isPrimary 保持，evidence 取 works 的）
          existing.evidence = w.evidence ? { paths: [String(w.evidence)] } : existing.evidence
        } else {
          edges.set(filmId, { filmId, isPrimary: false, evidence: w.evidence ? { paths: [String(w.evidence)] } : null })
        }
      }

      // 落边（幂等：忽略唯一键冲突）
      for (const edge of edges.values()) {
        await sequelize.query(
          `INSERT INTO share_film_map (id, shareId, filmId, isPrimary, evidence, createdAt)
           VALUES (REPLACE(UUID(),'-',''), ?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE isPrimary = GREATEST(isPrimary, VALUES(isPrimary))`,
          { replacements: [shareId, edge.filmId, edge.isPrimary ? 1 : 0, edge.evidence ? JSON.stringify(edge.evidence) : null], type: QueryTypes.INSERT }
        )
      }

      // 冗余计数刷新（在线边数）
      await this.refreshOnlineCount([...edges.keys()])
    } catch (e) {
      // fire-and-forget 调用方约定：挂接失败不阻塞主流程，记录即可
      logWarn(`${this.logTag} attachShareFilms 失败 shareId=${shareId}`, { error: (e as Error).message })
    }
  }

  /** 刷新指定 film 的在线版本数（share 在线 = deletedAt 空且 status=0） */
  async refreshOnlineCount(filmIds: string[]): Promise<void> {
    if (!filmIds.length) return
    await sequelize.query(
      `UPDATE share_film f SET onlineVersionCount = (
         SELECT COUNT(*) FROM share_film_map m JOIN share s ON s.id = m.shareId
         WHERE m.filmId = f.id AND s.deletedAt IS NULL AND s.status = 0)
       WHERE f.id IN (?)`,
      { replacements: [filmIds], type: QueryTypes.UPDATE }
    )
  }

  /**
   * 系列归组（D6：TMDB 合集 1:1 自动建）。
   * 对未归组的 movie 影片逐个拉详情：belongs_to_collection 有值 → find-or-create series
   * （按 tmdbCollectionIds 包含匹配）→ 挂 film.seriesId。
   * 人工系列（source=manual 的 series）不会被覆盖：film.seriesId 已有值即跳过。
   * @param limit 单次处理上限（默认 50，TMDB 限流友好）
   */
  async syncSeriesFromCollections(limit = 50): Promise<{ scanned: number; grouped: number; seriesCreated: number; noCollection: number; failed: number }> {
    const result = { scanned: 0, grouped: 0, seriesCreated: 0, noCollection: 0, failed: 0 }
    const films = await ShareFilm.findAll({
      where: { seriesId: null, tmdbId: { [Op.gt]: 0 }, mediaType: 'movie' },
      limit,
      order: [['onlineVersionCount', 'DESC']] // 高价值影片优先归组
    })

    for (const film of films) {
      result.scanned += 1
      try {
        const detail = await tmdbMetaService.tmdbGet(`/3/movie/${film.tmdbId}`, { language: 'zh-CN' }) as {
          belongs_to_collection?: { id: number; name: string; poster_path?: string | null; backdrop_path?: string | null; overview?: string } | null
        }
        const collection = detail.belongs_to_collection
        if (!collection?.id) {
          result.noCollection += 1
          continue
        }
        // find-or-create series：已有系列包含该合集 id 则复用
        let series = await ShareSeries.findOne({
          where: sequelize.where(
            sequelize.fn('JSON_CONTAINS', sequelize.col('tmdbCollectionIds'), String(collection.id)),
            1
          )
        })
        if (!series) {
          series = await ShareSeries.create({
            name: collection.name.replace(/\s*合集\s*$/, '') || collection.name,
            overview: (detail as { overview?: string }).overview ?? null,
            poster: collection.poster_path ?? null,
            backdrop: collection.backdrop_path ?? null,
            tmdbCollectionIds: [collection.id],
            source: 'tmdb',
            status: 0
          } as any)
          result.seriesCreated += 1
        }
        await film.update({ seriesId: series.id })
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
            genres: Array.isArray(detail.genres) ? detail.genres.map((g: { name: string }) => g.name) : film.genres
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
