/**
 * 存量书类 notFound 修复核心逻辑（纯函数 + 依赖注入，零生产库连接）
 *
 * 边界（与规格 .docs/12-02/存量notFound修复脚本设计.md 一致）：
 *   - 只处理「书名号+电子书格式」强信号的书类 notFound；影视 notFound 不纳入。
 *   - 判定/清洗直接 import 治本导出的纯函数（bookTitle.ts 轻量模块），禁止复制正则。
 *   - 禁止调用 MetaEnrichService.enrichForIngest / writeBack（会写本地 sequelize 库）。
 *   - provider 只查询；生产写库由入口脚本用独立 mysql2 逐条事务完成。
 */
import { randomUUID } from 'node:crypto'

import { inferBookByTitle, cleanBookQueryTitle } from '../../backend/apps/crossPlatformBackend/src/service/Share/MetaEnrichService/bookTitle'
import { guardFirstHitByTitle } from '../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService'
import { itemGroupKey } from '../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey'
import { cleanName } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { dice } from '../../backend/apps/crossPlatformBackend/src/utils/textSimilarity'

export type Outcome = 'matched' | 'not_found' | 'failed'
export type BookSource = 'googlebooks' | 'douban'

export const BOOK_SOURCES: BookSource[] = ['googlebooks', 'douban']
/** 与 MetaEnrichService.intervalMs 一致；连续失败上限防源整体封禁时空转 */
export const DEFAULT_INTERVAL_MS = 800
export const CONSECUTIVE_FAIL_LIMIT = 10
export const NOT_FOUND_RETRY_DAYS = 7

export interface ProviderItemLike {
  externalId: number
  mediaType: string
  title?: string
}
export interface ProviderResultLike {
  results: ProviderItemLike[]
}
export interface ProviderLike {
  search(query: string, type: 'multi', page: number): Promise<ProviderResultLike>
  fetchDetail(externalId: number, type: 'book'): Promise<any>
}
export interface CandidateRecord {
  source: BookSource
  externalId: number
  title: string
  accepted: boolean
  sim: number
  reason: string
}
export interface ResolveResult {
  outcome: Outcome
  query: string
  meta: any | null
  source: BookSource | null
  candidates: CandidateRecord[]
  errors: string[]
  detail: string
}
export interface CliOptions {
  dryRun: boolean
  force: boolean
  limit: number
  onlyIds: string[]
  retryFailed: boolean
  intervalMs: number
  error: string
}

/** JSON 列可能由 mysql2 返回字符串或对象 */
export function parseJson(value: any): any {
  if (value == null) return null
  if (typeof value !== 'string') return value
  try { return JSON.parse(value) } catch { return null }
}

/** metaMatchStatus 唯一派生口径的本地镜像（schema/share/Share.ts:133-137），单测断言对齐 */
export function deriveMetaMatchStatus(meta: any): 'matched' | 'not_found' {
  if (!meta) return 'unmatched' as any
  return meta.notFound ? 'not_found' : 'matched'
}

/**
 * 查询词：直接复用治本 helper（commit 16b54bf9 的轻量纯函数模块），只做长度守卫。
 * 1~80 字符之外记 no_query，零写库。
 */
export function prepareBookQuery(title: string): string {
  const query = cleanBookQueryTitle(String(title ?? '')).trim()
  return query.length >= 1 && query.length <= 80 ? query : ''
}

/** 行级二次守卫：即使 SQL 口径变动，JS 侧也按 team-lead 拍板的强信号口径复核 */
export function isEligibleBookRow(row: any): boolean {
  if (!row || row.deletedAt) return false
  if (Number(row.manualMatch ?? 0) !== 0) return false
  if (String(row.aiReviewStatus ?? '') === 'offline_illegal') return false
  if (String(row.sourceType ?? 'crawl') !== 'crawl') return false
  const meta = parseJson(row.tmdbMeta)
  if (!meta || Number(meta.tmdbId) !== 0 || meta.notFound !== true) return false
  if (String(meta.mediaType ?? '') !== 'movie') return false
  if (meta.source != null && String(meta.source) !== 'tmdb') return false
  return inferBookByTitle(String(row.title ?? '')) && prepareBookQuery(row.title).length > 0
}

/** 命中基础条件：书籍源 + 正外部 ID + 非 notFound + 非空标题 */
export function isBookHitMeta(meta: any, source: BookSource): boolean {
  if (!meta || !(Number(meta.tmdbId) > 0) || meta.notFound === true) return false
  if (meta.source !== source || String(meta.mediaType ?? '') !== 'book') return false
  const title = String(meta.title ?? '').trim()
  return title.length > 0 && title !== '(未命名)'
}

/**
 * 命中守卫：复用 TmdbMetaService.guardFirstHitByTitle（互相包含或 dice>=0.3）。
 * 书籍 meta 投影为 {title, original_title}；sim 仅用于报告，不参与判定。
 */
export function acceptBookCandidate(query: string, meta: any): { ok: boolean; sim: number; reason: string } {
  const passed = guardFirstHitByTitle(query, {
    title: String(meta?.title ?? ''),
    original_title: meta?.originalTitle ?? null
  } as any) !== null
  const q = cleanName(query)
  const zh = cleanName(String(meta?.title ?? ''))
  const orig = cleanName(String(meta?.originalTitle ?? ''))
  const sim = Math.max(q && zh ? dice(q, zh) : 0, q && orig ? dice(q, orig) : 0)
  return { ok: passed, sim: Math.round(sim * 1000) / 1000, reason: passed ? 'guard:pass' : 'guard:reject' }
}

function errMsg(e: any): string {
  return String(e?.message ?? e).slice(0, 200)
}

/**
 * 按 googlebooks → douban 逐源查询；每源最多评估 5 个 book 候选。
 * 单源异常≠查无：收集 errors，最终无命中且 errors 非空 → failed（零写库）；
 * 一源异常但另一源命中 → matched（errors 随报告记录 partial）。
 */
export async function resolveBookMeta(
  title: string,
  getProvider: (source: BookSource) => ProviderLike
): Promise<ResolveResult> {
  const query = prepareBookQuery(title)
  if (!query) {
    return { outcome: 'failed', query: '', meta: null, source: null, candidates: [], errors: ['no_query'], detail: 'no_query' }
  }

  const candidates: CandidateRecord[] = []
  const errors: string[] = []
  for (const source of BOOK_SOURCES) {
    let searchResult: ProviderResultLike
    try {
      searchResult = await getProvider(source).search(query, 'multi', 1)
    } catch (e: any) {
      errors.push(`${source}:search:${errMsg(e)}`)
      continue
    }
    const items = (searchResult?.results ?? []).filter(r => r?.mediaType === 'book').slice(0, 5)
    for (const item of items) {
      let meta: any
      try {
        meta = await getProvider(source).fetchDetail(Number(item.externalId), 'book')
      } catch (e: any) {
        errors.push(`${source}:detail:${errMsg(e)}`)
        continue
      }
      const verdict = acceptBookCandidate(query, meta)
      const hit = verdict.ok && isBookHitMeta(meta, source)
      const record: CandidateRecord = {
        source,
        externalId: Number(item.externalId),
        title: String(meta?.title ?? ''),
        accepted: hit,
        sim: verdict.sim,
        reason: hit ? verdict.reason : (!verdict.ok ? verdict.reason : 'meta:reject')
      }
      candidates.push(record)
      if (hit) {
        return { outcome: 'matched', query, meta, source, candidates, errors, detail: `hit:${source}:${record.externalId}` }
      }
    }
  }
  const outcome: Outcome = errors.length > 0 ? 'failed' : 'not_found'
  return {
    outcome,
    query,
    meta: null,
    source: null,
    candidates,
    errors,
    detail: outcome === 'failed' ? `source_error:${errors.length}` : 'all_sources_no_candidate'
  }
}

/** not_found 分支：原 JSON 深拷贝后仅覆盖 retrievedAt，保留 notFound/source/mediaType/tmdbId 原值 */
export function refreshRetrievedAt(originalMeta: any, now: string): any {
  const copy = JSON.parse(JSON.stringify(originalMeta ?? {}))
  copy.retrievedAt = now
  return copy
}

/** 命中 meta → 主绑定 ItemBase（e: 键，matchConfidence=0.9，status=0） */
export function buildItemBase(meta: any, now: string): Record<string, any> {
  const title = String(meta.title ?? '').slice(0, 200)
  const kind = String(meta.mediaType ?? 'book')
  const seasonNumber = 0
  const externalId = String(meta.tmdbId)
  const externalSource = String(meta.source ?? 'googlebooks')
  return {
    id: randomUUID().replace(/-/g, ''),
    groupKey: itemGroupKey({ title, kind, seasonNumber, externalSource, externalId }),
    title,
    kind,
    seasonNumber,
    externalSource,
    externalId,
    matchStatus: 'matched',
    matchConfidence: 0.9,
    originalTitle: meta.originalTitle ?? null,
    year: meta.year ?? null,
    releaseDate: meta.releaseDate ?? null,
    posterPath: meta.posterPath ?? null,
    overview: meta.overview || null,
    voteAverage: meta.voteAverage ?? null,
    genres: Array.isArray(meta.genres) && meta.genres.length ? JSON.stringify(meta.genres) : null,
    extraMeta: null,
    status: 0,
    createdAt: now,
    updatedAt: now
  }
}

/** 复刻 ItemService.resolveItem 的 upsert 语义（只补空、matchStatus 只升、confidence 取高） */
export function itemUpsertSql(base: Record<string, any>): { sql: string; params: any[] } {
  const cols = [
    'id', 'groupKey', 'title', 'kind', 'seasonNumber', 'externalSource', 'externalId',
    'matchStatus', 'matchConfidence', 'originalTitle', 'year', 'releaseDate', 'posterPath',
    'overview', 'voteAverage', 'genres', 'extraMeta', 'status', 'createdAt', 'updatedAt'
  ]
  const vals = cols.map((c) => base[c] ?? null)
  const updateCols = cols.filter((c) => !['id', 'groupKey', 'createdAt'].includes(c))
  const sets = updateCols.map((c) => {
    if (c === 'matchStatus') return `matchStatus = CASE WHEN FIELD(${c},'pending','notFound','matched','verified') > FIELD(COALESCE(matchStatus,'pending'),'pending','notFound','matched','verified') THEN VALUES(${c}) ELSE matchStatus END`
    if (c === 'matchConfidence') return `matchConfidence = CASE WHEN matchConfidence IS NULL OR VALUES(matchConfidence) > matchConfidence THEN VALUES(matchConfidence) ELSE matchConfidence END`
    if (c === 'updatedAt') return 'updatedAt = VALUES(updatedAt)'
    return `${c} = CASE WHEN ${c} IS NULL OR ${c} = '' THEN VALUES(${c}) ELSE ${c} END`
  })
  return {
    sql: `INSERT INTO share_item (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON DUPLICATE KEY UPDATE ${sets.join(',')}`,
    params: vals
  }
}

/** 写回 share 主行：id + 读时 title 快照 + 仍为 notFound 三条件，affected!==1 由调用方 rollback */
export function buildShareUpdateSql(
  share: { id: string; title: string },
  meta: any,
  status: 'matched' | 'not_found',
  now: string
): { sql: string; params: any[] } {
  return {
    sql: `UPDATE share SET tmdbMeta=?, metaMatchStatus=?, updatedAt=? WHERE id=? AND title=? AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.notFound'))='true'`,
    params: [JSON.stringify(meta), status, now, share.id, share.title]
  }
}

/** not_found 分支只刷 retrievedAt：连 metaMatchStatus 都不动（本就为 not_found） */
export function buildRetrievedAtUpdateSql(
  share: { id: string; title: string },
  meta: any,
  now: string
): { sql: string; params: any[] } {
  return {
    sql: `UPDATE share SET tmdbMeta=?, updatedAt=? WHERE id=? AND title=? AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.notFound'))='true'`,
    params: [JSON.stringify(meta), now, share.id, share.title]
  }
}

/** 主绑定镜像边：evidence/contentConfidence 均为 NULL（与 MetaEnrichService.writeBack 同语义） */
export function buildEdgeUpsertSql(itemId: string, shareId: string, now: string): { sql: string; params: any[] } {
  return {
    sql: `INSERT INTO share_item_map (id,itemId,shareId,evidence,contentConfidence,status,createdAt,updatedAt) VALUES (?,?,?,NULL,NULL,0,?,?) ON DUPLICATE KEY UPDATE updatedAt=VALUES(updatedAt)`,
    params: [randomUUID().replace(/-/g, ''), itemId, shareId, now, now]
  }
}

/** 重绑（ItemService/index.ts:288-313）：删旧 evidence=NULL 边；旧 item 无剩余边则硬删 */
export function buildRebindSql(oldItemIds: string[], newItemId: string, shareId: string): Array<{ sql: string; params: any[] }> {
  const out: Array<{ sql: string; params: any[] }> = [{
    sql: 'DELETE FROM share_item_map WHERE shareId=? AND evidence IS NULL AND itemId<>?',
    params: [shareId, newItemId]
  }]
  for (const oldId of oldItemIds.filter(id => id && id !== newItemId)) {
    out.push({
      sql: 'DELETE FROM share_item WHERE id=? AND NOT EXISTS (SELECT 1 FROM share_item_map m WHERE m.itemId=?)',
      params: [oldId, oldId]
    })
  }
  return out
}

/** 捞数 SQL：逗号 JOIN + DISTINCT（MySQL 8.4 的 EXISTS 相关子查询 JSON_TABLE 恒 0 坑） */
const WHERE_BASE = `FROM share s, JSON_TABLE(s.tmdbMeta, '$' COLUMNS (m JSON PATH '$')) jt
 WHERE s.deletedAt IS NULL
   AND COALESCE(s.manualMatch,0)=0
   AND COALESCE(s.aiReviewStatus,'')<>'offline_illegal'
   AND COALESCE(s.sourceType,'crawl')='crawl'
   AND CAST(jt.m->>'$.notFound' AS CHAR)='true'
   AND CAST(jt.m->>'$.tmdbId' AS UNSIGNED)=0
   AND CAST(jt.m->>'$.mediaType' AS CHAR)='movie'
   AND COALESCE(CAST(jt.m->>'$.source' AS CHAR),'tmdb')='tmdb'`
/** 强信号口径与 inferBookByTitle 完全一致（含 txt），大小写不敏感 */
const WHERE_BOOK = ` AND LOWER(s.title) REGEXP '《[^》]+》'
   AND LOWER(s.title) REGEXP '(azw3|epub|mobi|pdf|azw|djvu|txt)'`

export function buildTargetSql(onlyIds: string[]): { sql: string; params: any[] } {
  let sql = `SELECT DISTINCT s.id,s.title,s.platform,s.tmdbMeta,s.metaMatchStatus,s.manualMatch,s.aiReviewStatus,s.sourceType, CAST(jt.m->>'$.retrievedAt' AS CHAR) AS retrievedAt ${WHERE_BASE}${WHERE_BOOK}`
  const params: any[] = []
  if (onlyIds.length) {
    sql += ` AND s.id IN (${onlyIds.map(() => '?').join(',')})`
    params.push(...onlyIds)
  }
  // DISTINCT 下 ORDER BY 必须用 SELECT list 里的同一表达式（别名最稳），
  // 否则 MySQL 8.4 报 ER_FIELD_IN_ORDER_NOT_SELECT
  sql += ` ORDER BY retrievedAt ASC`
  return { sql, params }
}

/** 全量 notFound 池计数（启动数量级自检，防 SQL 写错导致大范围误改） */
export const COUNT_POOL_SQL = `SELECT COUNT(DISTINCT s.id) AS n ${WHERE_BASE}`
/** 书类目标计数（信息展示，不用 12k 阈值卡它） */
export const COUNT_TARGET_SQL = `SELECT COUNT(DISTINCT s.id) AS n ${WHERE_BASE}${WHERE_BOOK}`

/**
 * 候选池数量级下限：COUNT_POOL_SQL 带 8 个过滤条件（实际约 811 条），
 * 不能用「全量 notFound 12070±30%」口径卡它；只防 SQL 写错导致 0 条空跑。
 */
export const MIN_CANDIDATE_POOL = 100
export function assertCandidatePoolCount(pool: number): void {
  if (!Number.isFinite(pool) || pool < MIN_CANDIDATE_POOL) {
    throw new Error(`候选池数量级自检失败：pool=${pool}，预期至少 ${MIN_CANDIDATE_POOL} 条（防 SQL 写错空跑）`)
  }
}

/** CLI 解析：dry-run / force 互斥，必须显式指定其一 */
export function parseCliArgs(argv: string[]): CliOptions {
  const arg = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
  const flag = (name: string) => argv.includes(`--${name}`)
  const dryRun = flag('dry-run')
  const force = flag('force')
  let error = ''
  if (dryRun === force) error = '必须且只能指定 --dry-run 或 --force 之一'
  const limitRaw = Number(arg('limit') ?? 0)
  const intervalRaw = Number(arg('interval-ms') ?? DEFAULT_INTERVAL_MS)
  return {
    dryRun,
    force,
    limit: Number.isFinite(limitRaw) && limitRaw >= 0 ? Math.floor(limitRaw) : 0,
    onlyIds: arg('only')?.split(',').filter(Boolean) ?? [],
    retryFailed: flag('retry-failed'),
    intervalMs: Number.isFinite(intervalRaw) && intervalRaw >= 0 ? Math.floor(intervalRaw) : DEFAULT_INTERVAL_MS,
    error
  }
}

/** 连接边界自检：本地（sequelize）与生产（mysql2）必须不同 host/port/database */
export function assertProdLocalDistinct(
  local: { host: string; port: number; database: string },
  prod: { host: string; port: number; database: string }
): void {
  const same = local.host === prod.host && local.port === prod.port && local.database === prod.database
  if (same) throw new Error(`本地库与生产库连接相同（${prod.host}:${prod.port}/${prod.database}），拒绝启动`)
  const localIsLoopback = /^(127\.0\.0\.1|localhost|::1)$/i.test(local.host)
  if (!localIsLoopback) throw new Error(`initDatabase 必须指向本机回环地址，实际 ${local.host}，拒绝启动`)
}

/** 进度读取：断点续跑；--retry-failed 时把 failed 行重新纳入 */
export function loadDoneIds(lines: string[], retryFailed: boolean): Set<string> {
  const done = new Set<string>()
  for (const line of lines) {
    if (!line.trim()) continue
    try {
      const j = JSON.parse(line)
      if (!j?.id || j.done !== true) continue
      if (retryFailed && j.outcome === 'failed') continue
      done.add(j.id)
    } catch { /* 忽略坏行 */ }
  }
  return done
}

export function shouldPause(consecutiveFailures: number): boolean {
  return consecutiveFailures >= CONSECUTIVE_FAIL_LIMIT
}
