/**
 * ShareItem Service - item 化模型写入口（.docs/09-22/资源item化模型重构需求实现文档.md 步骤 4；
 * 0923-item-normalize 规范化改造：item 变全站唯一条目实体 + share_item_map 关联边表）
 *
 * 写路径语义：一行 item = 全站唯一逻辑条目（「黑镜 S4」全站一行，groupKey 唯一键归并）；
 * 「哪些资源包含它」= share_item_map 边（itemId+shareId 唯一，边挂 evidence/contentConfidence）。
 * 写入动作统一为「解析或创建条目（resolveItem）+ 挂边（upsertEdge）」，对调用方签名不变。
 *
 * 条目元数据合并（resolveItem 已存在时）：null 字段补上不覆盖清空；matchStatus 只升不降
 * （verified>matched>pending/notFound，降级尝试忽略，升到 verified 的同时落 verifiedAt）；
 * matchConfidence 冲突取更高一方。
 * 别名单向归并（防重复条目分叉）：同一逻辑条目先以 t: 键入库（当时 notFound）、后拿到真实外部 ID
 * 再写入会算出 e: 键——e: 键新建时收编同名 t: 旧条目（过继边 + 补元数据 + 硬删旧行，见
 * adoptTitleAliasItems）；只做 e: 收编 t: 单向，t: 写入不反向触碰已有 e: 条目。
 * 失败语义与 attachShareFilms 一致：fire-and-forget 调用方约定，自吞异常仅告警。
 */
import { Op } from 'sequelize'
import ShareItem, { type ItemEvidence, type ItemExternalSource, type ItemKind, type ItemMatchStatus } from '@/schema/share/ShareItem'
import ShareItemMap from '@/schema/share/ShareItemMap'
import { itemGroupKey } from '@/service/Share/shared/itemGroupKey'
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

/** resolveItem 的条目级入参（跨资源共享部分；evidence/contentConfidence 属资源维度走边表） */
interface ItemBase extends Record<string, unknown> {
  title: string
  kind: string
  seasonNumber: number
  externalSource: ItemExternalSource
  externalId: string
  matchStatus: ItemMatchStatus
  matchConfidence: number | null
  originalTitle: string | null
  year: number | null
  releaseDate: string | null
  posterPath: string | null
  overview: string | null
  voteAverage: number | null
  genres: string[] | null
  extraMeta: Record<string, unknown> | null
}

/** 读路径回传形状 = item 全字段 plain + 边上三字段（保持旧「行」形状兼容，消费方按 it.evidence?.paths 取值） */
export type ShareItemWithEdge = Record<string, any>

/** 证据路径单条上限（防异常输入撑爆 JSON） */
const MAX_PATHS = 20

/** matchStatus 升级序（只升不降；pending 与 notFound 同层，互不算升降） */
const MATCH_STATUS_RANK: Record<ItemMatchStatus, number> = { verified: 3, matched: 2, pending: 1, notFound: 1 }

/** 条目级元数据合并字段（null 补齐、有值不覆盖） */
const META_FILL_KEYS = [
  'originalTitle', 'year', 'releaseDate', 'posterPath', 'overview', 'voteAverage', 'genres', 'extraMeta'
] as const

/** 读路径 item 字段白名单（仓储纪律：attributes 显式投影，不 SELECT *） */
const ITEM_ATTRIBUTES = [
  'id', 'groupKey', 'title', 'originalTitle', 'kind', 'seasonNumber',
  'externalSource', 'externalId', 'matchStatus', 'matchConfidence', 'verifiedAt',
  'year', 'releaseDate', 'posterPath', 'overview', 'voteAverage', 'genres', 'extraMeta',
  'status', 'createdAt', 'updatedAt'
] as const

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

/** 值是否值得落库（null/undefined/空串/空数组视为无值；externalSource 的 none 视为无正 ID） */
function isMeaningful(key: string, v: unknown): boolean {
  if (v === null || v === undefined || v === '') return false
  if (key === 'genres' && Array.isArray(v) && v.length === 0) return false
  if (key === 'externalSource' && v === 'none') return false
  return true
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

/** 合并边 evidence：paths 并集；sizeHint 保留原键、新旧都有取新 */
function mergeEdgeEvidence(existing: ItemEvidence | null, incoming: ItemEvidence | null): ItemEvidence | null {
  const paths = mergePaths(existing, incoming?.paths ?? null)
  const sizeHint = incoming?.sizeHint ?? existing?.sizeHint
  if (!paths && !sizeHint) return null
  return { paths: paths ?? [], ...(sizeHint ? { sizeHint } : {}) }
}

export default class ShareItemService {
  private readonly logTag = '[ShareItemService]'

  /**
   * 解析或创建全站唯一条目：groupKey = itemGroupKey(base)（e:外部ID / t:规整标题 两类口径），
   * findOrCreate({where:{groupKey}})；已存在时做元数据合并（见文件头注释）后 save，返回条目 id。
   * e: 键新建时单向收编同名 t: 旧条目（adoptTitleAliasItems，防同一内容 t:/e: 两条分叉）。
   */
  private async resolveItem(base: ItemBase): Promise<string> {
    const groupKey = itemGroupKey(base)
    const defaults: Record<string, unknown> = { ...(base as Record<string, unknown>), groupKey }
    // 创建即 verified → 落校验时间（ItemBase 无此列，创建分支在 defaults 上按需补）
    if (base.matchStatus === 'verified') defaults.verifiedAt = new Date()
    const [row, created] = await ShareItem.findOrCreate({
      where: { groupKey },
      defaults: defaults as any
    })
    if (created) {
      await this.adoptTitleAliasItems(row, groupKey, base)
      return row.id
    }

    const patch: Record<string, unknown> = {}
    // 元数据：null 字段补上（不覆盖已有值）
    for (const key of META_FILL_KEYS) {
      const incoming = base[key]
      if (isMeaningful(key, incoming) && !isMeaningful(key, row.get(key as any))) patch[key] = incoming
    }
    // 外部 ID：t: 键归并的行可能缺正 ID（首次 rule 识别 none，后被 tmdb 命中）——补齐不覆盖
    if (isMeaningful('externalSource', base.externalSource) && !isMeaningful('externalSource', row.externalSource)) {
      patch.externalSource = base.externalSource
    }
    if (base.externalId && !row.externalId) patch.externalId = base.externalId
    // matchStatus 只升不降（降级尝试忽略）
    if (MATCH_STATUS_RANK[base.matchStatus] > MATCH_STATUS_RANK[row.matchStatus]) patch.matchStatus = base.matchStatus
    // 升到 verified 的那一刻落校验时间
    if (patch.matchStatus === 'verified') patch.verifiedAt = new Date()
    // matchConfidence 冲突取更高一方
    if (typeof base.matchConfidence === 'number' && (row.matchConfidence === null || base.matchConfidence > row.matchConfidence)) {
      patch.matchConfidence = base.matchConfidence
    }
    if (Object.keys(patch).length) await row.update(patch)
    return row.id
  }

  /**
   * t: 别名单向收编（只做 e: 收编 t:）：e: 键条目新建时，查同内容 t: 键的旧条目（先以 notFound
   * 入库、后拿到真实外部 ID 产生的分叉行）——①边全部过继到新条目（uk(itemId,shareId) 冲突即两边
   * 已有同 share 边时，旧边 evidence 并进新边再删旧边）；②旧行富元数据按 META_FILL_KEYS 补齐新行；
   * ③硬删旧行（ShareItem paranoid:false 本就无软删）。单向性：t: 写入不反向触碰已有 e: 条目，
   * 避免低置信 notFound 写入污染高置信条目。锦上添花语义：全程 try/catch，失败仅告警不阻断主写入。
   */
  private async adoptTitleAliasItems(row: ShareItem, groupKey: string, base: ItemBase): Promise<void> {
    try {
      // 仅 e: 键需要收编（t: 键的「另一口径」别名即自身）
      if (!groupKey.startsWith('e:')) return
      const aliasKey = itemGroupKey({ ...base, externalSource: 'none', externalId: '' })
      if (!aliasKey || aliasKey === groupKey) return
      const aliasRows = await ShareItem.findAll({ where: { groupKey: aliasKey, status: 0 } })
      for (const oldRow of aliasRows) {
        // ① 过继边：无冲突 = 旧边原样改挂新条目；冲突 = 旧边 evidence/置信度并进已存在的新边后删旧边
        const oldEdges = await ShareItemMap.findAll({ where: { itemId: oldRow.id } })
        for (const oldEdge of oldEdges) {
          const shareId = oldEdge.shareId
          const [newEdge, edgeCreated] = await ShareItemMap.findOrCreate({
            where: { itemId: row.id, shareId },
            defaults: {
              itemId: row.id,
              shareId,
              evidence: oldEdge.evidence ?? null,
              contentConfidence: oldEdge.contentConfidence ?? null,
              status: oldEdge.status
            }
          })
          if (edgeCreated) continue
          const edgePatch: Record<string, unknown> = {}
          const merged = mergeEdgeEvidence(newEdge.evidence ?? null, oldEdge.evidence ?? null)
          if (JSON.stringify(merged) !== JSON.stringify(newEdge.evidence ?? null)) edgePatch.evidence = merged
          if (newEdge.contentConfidence === null && oldEdge.contentConfidence !== null) {
            edgePatch.contentConfidence = oldEdge.contentConfidence
          }
          if (Object.keys(edgePatch).length) await newEdge.update(edgePatch)
          await oldEdge.destroy()
        }
        // ② 旧行富元数据补齐新行（null 补上不覆盖，如旧行有海报新行没有）
        const metaPatch: Record<string, unknown> = {}
        for (const key of META_FILL_KEYS) {
          const incoming = oldRow.get(key as any)
          if (isMeaningful(key, incoming) && !isMeaningful(key, row.get(key as any))) metaPatch[key] = incoming
        }
        if (Object.keys(metaPatch).length) await row.update(metaPatch)
        // ③ 硬删旧行
        await oldRow.destroy()
        logInfo(`${this.logTag} t: 别名收编完成 aliasKey=${aliasKey} oldId=${oldRow.id} newId=${row.id}`)
      }
    } catch (e) {
      logWarn(`${this.logTag} t: 别名收编失败（不阻断主写入）groupKey=${groupKey}`, { error: (e as Error).message })
    }
  }

  /**
   * 挂边（资源↔条目）：uk(itemId, shareId) findOrCreate；已存在时 evidence.paths 并集合并
   * （同一资源对同一条目多次识别，路径互补；sizeHint 保留原键、都有取新），
   * contentConfidence 仅在原边为空时补齐（不覆盖已有识别结果）
   */
  private async upsertEdge(
    shareId: string,
    itemId: string,
    evidence: ItemEvidence | null,
    contentConfidence: number | null
  ): Promise<void> {
    const [row, created] = await ShareItemMap.findOrCreate({
      where: { itemId, shareId },
      defaults: { itemId, shareId, evidence, contentConfidence, status: 0 }
    })
    if (created) return
    const patch: Record<string, unknown> = {}
    const merged = mergeEdgeEvidence(row.evidence ?? null, evidence)
    if (JSON.stringify(merged) !== JSON.stringify(row.evidence ?? null)) patch.evidence = merged
    if (row.contentConfidence === null && typeof contentConfidence === 'number') patch.contentConfidence = contentConfidence
    if (Object.keys(patch).length) await row.update(patch)
  }

  /**
   * 主绑定 → 条目 + 主绑定边（资源级主条目；tmdbMeta 的镜像，不改变 tmdbMeta 自身职责）。
   * custom 来源的伪 ID（时间戳）原样入 externalId——item 表外键本就是字符串，无 hack 语义。
   * 主绑定边 evidence=null（主条目来自资源级 tmdbMeta，无文件树证据）
   */
  async upsertPrimaryItem(shareId: string, meta: TmdbMetaColumn | null): Promise<void> {
    if (!meta || !meta.title) return
    const externalId = Number(meta.tmdbId) > 0 ? String(meta.tmdbId) : ''
    const source = toExternalSource(meta.source)
    const itemId = await this.resolveItem({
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
      extraMeta: (meta as any).collectionName ? { collectionName: (meta as any).collectionName } : null
    })
    await this.upsertEdge(shareId, itemId, null, null)
  }

  /** 富化后的 works → 条目 + 出现边（批量；每条 work 一条边，evidence=该 work 的树路径） */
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
      const itemId = await this.resolveItem({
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
        extraMeta: w.extraMeta ?? (w.sizeHint ? { sizeHint: w.sizeHint } : null)
      })
      const evidence: ItemEvidence | null = w.evidence
        ? { paths: [String(w.evidence)], ...(w.sizeHint ? { sizeHint: w.sizeHint } : {}) }
        : null
      await this.upsertEdge(
        shareId,
        itemId,
        evidence,
        typeof w.contentConfidence === 'number' ? w.contentConfidence : null
      )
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

  /**
   * 资源的全部正常条目（详情页内容清单用）：边（status=0）→ 批查条目 → 拼装旧「行」形状
   * （item plain + shareId/evidence/contentConfidence，消费方按 it.evidence?.paths 取证据）
   */
  async listShareItems(shareId: string): Promise<ShareItemWithEdge[]> {
    const edges = await ShareItemMap.findAll({
      where: { shareId, status: 0 },
      attributes: ['itemId', 'evidence', 'contentConfidence'],
      raw: true
    })
    if (!edges.length) return []
    const itemIds = [...new Set(edges.map((e: any) => String(e.itemId)))]
    const items = await ShareItem.findAll({
      where: { id: { [Op.in]: itemIds }, status: 0 },
      attributes: [...ITEM_ATTRIBUTES],
      order: [['kind', 'ASC'], ['seasonNumber', 'ASC'], ['title', 'ASC']]
    })
    const edgeByItem = new Map(edges.map((e: any) => [String(e.itemId), e]))
    return items.map((it) => {
      const plain = it.get({ plain: true }) as Record<string, any>
      const edge = edgeByItem.get(String(plain.id))
      return {
        ...plain,
        shareId,
        evidence: edge?.evidence ?? null,
        contentConfidence: edge?.contentConfidence ?? null
      }
    })
  }

  /** 按 id 批量取条目（供读侧聚合）；仅正常状态；返回 = item plain + shareId + 边 evidence/contentConfidence */
  async listItemsByShareIds(shareIds: string[]): Promise<ShareItemWithEdge[]> {
    if (!shareIds.length) return []
    const edges = await ShareItemMap.findAll({
      where: { shareId: { [Op.in]: shareIds }, status: 0 },
      attributes: ['itemId', 'shareId', 'evidence', 'contentConfidence'],
      raw: true
    })
    if (!edges.length) return []
    const itemIds = [...new Set(edges.map((e: any) => String(e.itemId)))]
    const items = await ShareItem.findAll({
      where: { id: { [Op.in]: itemIds }, status: 0 },
      attributes: [...ITEM_ATTRIBUTES],
      order: [['title', 'ASC']]
    })
    const itemById = new Map(items.map((it) => [String(it.get('id')), it.get({ plain: true }) as Record<string, any>]))
    // 同一条目可被多个资源包含（多条边）：一条边一行，保持旧「行=资源×条目」的下游消费形状
    const rows = edges
      .map((e: any) => {
        const item = itemById.get(String(e.itemId))
        if (!item) return null
        return { ...item, shareId: String(e.shareId), evidence: e.evidence ?? null, contentConfidence: e.contentConfidence ?? null }
      })
      .filter(Boolean) as ShareItemWithEdge[]
    return rows.sort((a, b) => (String(a.title) < String(b.title) ? -1 : 1))
  }

  /**
   * 找一个条目组（同 externalId+season）在指定资源范围内的成员 shareId 集合。
   * externalId 为裸外部 ID（不带领域前缀）；先按 externalId+season 定位条目，再经边表∩shareIds 去重
   */
  async findGroupShareIds(externalId: string, seasonNumber: number, shareIds: string[]): Promise<string[]> {
    if (!externalId || !shareIds.length) return []
    const items = await ShareItem.findAll({
      where: { externalId, seasonNumber, status: 0 },
      attributes: ['id'],
      raw: true
    })
    if (!items.length) return []
    const edges = await ShareItemMap.findAll({
      where: {
        itemId: { [Op.in]: items.map((r: any) => String(r.id)) },
        shareId: { [Op.in]: shareIds },
        status: 0
      },
      attributes: ['shareId'],
      raw: true
    })
    return [...new Set(edges.map((r: any) => String(r.shareId)))]
  }

  /**
   * custom 重绑=替换语义：custom 伪 ID 稳定后同键条目必然已存在（syncShareItems 先行），
   * 此处以管理员人工断言覆盖条目元数据——resolveItem 的合并只补 null 不改已有标题，
   * 无法表达「重绑纠正」。仅对 source=custom 生效。
   */
  async overwriteCustomPrimary(shareId: string, meta: TmdbMetaColumn): Promise<void> {
    if (!meta.title || meta.source !== 'custom') return
    const groupKey = itemGroupKey({
      title: normTitle(meta.title),
      kind: String(meta.mediaType || 'other'),
      seasonNumber: 0,
      externalSource: 'custom',
      externalId: String(meta.tmdbId)
    })
    const row = await ShareItem.findOne({ where: { groupKey } })
    if (!row) return
    await row.update({
      title: normTitle(meta.title),
      kind: String(meta.mediaType || 'other') as ItemKind,
      originalTitle: meta.originalTitle ?? null,
      year: meta.year ?? null,
      releaseDate: meta.releaseDate ?? null,
      posterPath: meta.posterPath ?? null,
      overview: meta.overview || null,
      voteAverage: meta.voteAverage ?? null,
      genres: Array.isArray(meta.genres) ? meta.genres : null,
      matchStatus: 'matched',
      matchConfidence: 1,
      verifiedAt: new Date()
    })
    logInfo(`${this.logTag} overwriteCustomPrimary shareId=${shareId.slice(0, 8)} groupKey=${groupKey}`)
  }

  /** 按主键查单个正常条目（plain），无则 null */
  async findItemById(id: string): Promise<Record<string, any> | null> {
    if (!id) return null
    const row = await ShareItem.findOne({ where: { id, status: 0 }, attributes: [...ITEM_ATTRIBUTES] })
    return row ? (row.get({ plain: true }) as Record<string, any>) : null
  }

  /** 按 id 或 groupKey（e:/t: 前缀键）查单个正常条目（plain），无则 null */
  async findItemByKey(idOrKey: string): Promise<Record<string, any> | null> {
    const key = String(idOrKey ?? '').trim()
    if (!key) return null
    const where = /^[0-9a-f]{32}$/i.test(key) ? { id: key, status: 0 } : { groupKey: key, status: 0 }
    const row = await ShareItem.findOne({ where, attributes: [...ITEM_ATTRIBUTES] })
    return row ? (row.get({ plain: true }) as Record<string, any>) : null
  }

  /** 按条目 ids 批量取关联边（plain：itemId/shareId/evidence/contentConfidence/status），含隐藏边不过滤 */
  async listEdgesByItemIds(itemIds: string[]): Promise<Record<string, any>[]> {
    if (!itemIds.length) return []
    return ShareItemMap.findAll({
      where: { itemId: { [Op.in]: itemIds } },
      attributes: ['itemId', 'shareId', 'evidence', 'contentConfidence', 'status'],
      raw: true
    }) as Promise<Record<string, any>[]>
  }
}

export const shareItemService = new ShareItemService()
