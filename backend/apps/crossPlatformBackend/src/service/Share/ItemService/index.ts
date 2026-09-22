/**
 * ShareItem Service - item 化模型写入口（.docs/09-22/资源item化模型重构需求实现文档.md 步骤 4）
 *
 * 职责：把「主绑定 tmdbMeta + 富化后的 works 清单」折叠为 share_item 行（item 多对一 → share）。
 * 与旧 FilmService.attachShareFilms（film 行 + map 边）并存双写：读路径切到 item 后停写旧体系（步骤 6）。
 *
 * 幂等：uk(shareId, title, kind, seasonNumber) findOrCreate；已存在时更新元数据并合并证据路径。
 * 失败语义与 attachShareFilms 一致：fire-and-forget 调用方约定，自吞异常仅告警。
 */
import { Op } from 'sequelize'
import ShareItem, { type ItemExternalSource, type ItemMatchStatus } from '@/schema/share/ShareItem'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import { info as logInfo, warn as logWarn } from '@/config/log4j'

/** 与 FilmService.WorkItem 同构（enrichWorks 产出形态） */
interface WorkItem {
  title: string
  tmdbId?: number
  mediaType?: 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other'
  seasonNumber?: number | null
  originalTitle?: string | null
  releaseDate?: string | null
  year?: number | null
  posterPath?: string | null
  overview?: string | null
  voteAverage?: number | null
  genres?: string[] | null
  source?: string
  evidence?: string | null
  sizeHint?: string | null
  contentTypeSource?: string | null
  contentConfidence?: number | null
  extraMeta?: Record<string, unknown> | null
}

/** 证据路径单条上限（防异常输入撑爆 JSON） */
const MAX_PATHS = 20

/** enrich 的 source → item externalSource 枚举（rule 等站内来源落 none） */
function toExternalSource(source: string | null | undefined): ItemExternalSource {
  const s = String(source ?? '')
  if (['tmdb', 'rawg', 'googlebooks', 'anilist', 'bangumi', 'custom'].includes(s)) return s as ItemExternalSource
  return 'none'
}

/** 特殊空格归一（网盘文件名常见 NBSP/U+3000；与回填脚本同口径） */
function normTitle(s: string): string {
  return String(s ?? '').replace(/[\u00a0\u2002-\u200a\u202f\u3000]/g, ' ').trim().slice(0, 200)
}

function mergePaths(existing: unknown, incoming: string[] | null): string[] | null {
  const set: string[] = []
  for (const p of [...((existing as any)?.paths ?? []), ...(incoming ?? [])]) {
    const v = String(p ?? '').trim()
    if (v && !set.includes(v)) set.push(v)
    if (set.length >= MAX_PATHS) break
  }
  return set.length ? set : null
}

export default class ShareItemService {
  private readonly logTag = '[ShareItemService]'

  /**
   * 单条 upsert：uk(shareId,title,kind,seasonNumber)；已存在时元数据有值才覆盖（不回退清空），
   * 证据路径取并集（同一资源的同一 item 多次识别/识别来源不同，路径互补）
   */
  private async upsertOne(base: Record<string, unknown>): Promise<void> {
    const [existing] = (await ShareItem.findOrCreate({
      where: {
        shareId: base.shareId as string,
        title: base.title as string,
        kind: base.kind as string,
        seasonNumber: base.seasonNumber as number
      },
      defaults: base as any
    })) as any[]
    if (!existing) return
    const patch: Record<string, unknown> = {}
    for (const key of ['externalSource', 'externalId', 'matchStatus', 'originalTitle', 'releaseDate', 'posterPath', 'overview', 'voteAverage', 'genres', 'extraMeta', 'contentConfidence'] as const) {
      const incoming = base[key]
      const current = existing.get(key as any)
      const incomingMeaningful =
        incoming !== null && incoming !== undefined && incoming !== '' &&
        !(key === 'genres' && Array.isArray(incoming) && incoming.length === 0) &&
        !(key === 'externalSource' && incoming === 'none')
      if (incomingMeaningful && !current) patch[key] = incoming
      else if (incomingMeaningful && key === 'matchStatus' && incoming === 'verified') patch[key] = incoming
    }
    const merged = mergePaths(existing.get('evidence' as any), (base.evidence as any)?.paths ?? null)
    if (merged) patch.evidence = { paths: merged }
    if (Object.keys(patch).length) await existing.update(patch)
  }

  /**
   * 主绑定 → item 行（资源级主条目；tmdbMeta 的镜像，不改变 tmdbMeta 自身职责）。
   * custom 来源的伪 ID（时间戳）原样入 externalId——item 表外键本就是字符串，无 hack 语义
   */
  async upsertPrimaryItem(shareId: string, meta: TmdbMetaColumn | null): Promise<void> {
    if (!meta || !meta.title) return
    const externalId = Number(meta.tmdbId) > 0 ? String(meta.tmdbId) : ''
    const source = toExternalSource(meta.source)
    await this.upsertOne({
      shareId,
      title: normTitle(meta.title),
      kind: (meta.mediaType || 'movie') as string,
      seasonNumber: 0,
      externalSource: source,
      externalId,
      matchStatus: externalId ? 'matched' : 'pending',
      matchConfidence: externalId ? 0.9 : null,
      originalTitle: meta.originalTitle ?? null,
      year: meta.year ?? null,
      releaseDate: meta.releaseDate ?? null,
      posterPath: meta.posterPath ?? null,
      overview: meta.overview || null,
      voteAverage: meta.voteAverage ?? null,
      genres: Array.isArray(meta.genres) ? meta.genres : null,
      extraMeta: (meta as any).collectionName ? { collectionName: (meta as any).collectionName } : null,
      evidence: null,
      contentConfidence: null
    })
  }

  /** 富化后的 works → item 行（批量） */
  async upsertItemsFromWorks(shareId: string, works: WorkItem[]): Promise<void> {
    for (const w of works ?? []) {
      if (!w?.title) continue
      const kind = String(w.mediaType ?? 'other')
      const seasonNumber = Number(w.seasonNumber) > 0 ? Number(w.seasonNumber) : 0
      const volumeId = (w.extraMeta as any)?.volumeId
      const externalId = Number(w.tmdbId) > 0 ? String(Number(w.tmdbId)) : (volumeId ? String(volumeId) : '')
      const source = toExternalSource(w.source)
      const notFound = (w as any).notFound === true
      const matchStatus: ItemMatchStatus = externalId ? 'matched' : notFound ? 'notFound' : 'pending'
      await this.upsertOne({
        shareId,
        title: normTitle(w.title),
        kind,
        seasonNumber,
        externalSource: externalId ? source : 'none',
        externalId,
        matchStatus,
        matchConfidence: externalId ? 0.8 : null,
        originalTitle: w.originalTitle ?? null,
        year: w.year ?? null,
        releaseDate: w.releaseDate ?? null,
        posterPath: w.posterPath ?? null,
        overview: w.overview || null,
        voteAverage: w.voteAverage ?? null,
        genres: Array.isArray(w.genres) ? w.genres : null,
        extraMeta: w.extraMeta ?? (w.sizeHint ? { sizeHint: w.sizeHint } : null),
        evidence: w.evidence ? { paths: [String(w.evidence)] } : null,
        contentConfidence: typeof w.contentConfidence === 'number' ? w.contentConfidence : null
      })
    }
  }

  /**
   * 管道统一入口：主绑定 + works 一次同步（爬取 hook / 批量审查双引擎 / runner / 手动重绑共用）。
   * fire-and-forget：失败仅告警不抛出（与 attachShareFilms 调用约定一致）
   */
  async syncShareItems(shareId: string, meta: TmdbMetaColumn | null, works: WorkItem[]): Promise<void> {
    try {
      await this.upsertPrimaryItem(shareId, meta)
      await this.upsertItemsFromWorks(shareId, works)
      logInfo(`${this.logTag} syncShareItems shareId=${shareId.slice(0, 8)} works=${works?.length ?? 0}`)
    } catch (e) {
      logWarn(`${this.logTag} syncShareItems 失败 shareId=${shareId}`, { error: (e as Error).message })
    }
  }

  /** 资源的全部正常 item 行（详情页内容清单用） */
  async listShareItems(shareId: string) {
    return ShareItem.findAll({ where: { shareId, status: 0 }, order: [['kind', 'ASC'], ['seasonNumber', 'ASC'], ['title', 'ASC']] })
  }

  /** 按 id 批量取 item（供读侧聚合）；仅正常状态 */
  async listItemsByShareIds(shareIds: string[]) {
    if (!shareIds.length) return []
    return ShareItem.findAll({ where: { shareId: shareIds, status: 0 }, order: [['title', 'ASC']] })
  }

  /** 找一个资源组（同 externalId+season）在指定资源范围内的成员 shareId 集合 */
  async findGroupShareIds(externalId: string, seasonNumber: number, shareIds: string[]): Promise<string[]> {
    if (!externalId || !shareIds.length) return []
    const rows = await ShareItem.findAll({
      where: { externalSource: 'tmdb', externalId, seasonNumber, shareId: { [Op.in]: shareIds }, status: 0 },
      attributes: ['shareId'],
      raw: true
    })
    return [...new Set(rows.map((r: any) => r.shareId))]
  }
}

export const shareItemService = new ShareItemService()
