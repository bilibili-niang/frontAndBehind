/**
 * TmdbMeta Service - TMDB 影视元数据富化
 *
 * 背景：2026-09-03 标题富化。share.title 查 TMDB（/3/search/movie + /3/search/tv）
 * 拿海报/简介/评分/类型，落 share.tmdbMeta（JSON 列，见 schema TmdbMetaColumn）。
 *
 * 网络方案（同 .temp/tmdb-demo/tmdb-demo.ts，已验证）：本机 DNS 解析 api.themoviedb.org
 * 被污染，用 CloudFront 固定 IP 直连（servername/Host 头保持域名，TLS 校验正常）；
 * 固定 IP 失败时回退一次常规 DNS 请求（生产腾讯云出口 DNS 正常）。
 * 凭据：cron_config 表 tmdb_config 键（单一数据源，无 env/文件兜底——项目规则 CLAUDE.md §6），
 * 经 /admin/share/tmdb-config 接口读写；fixedIp 失效时接口换新即可，无需改代码。
 */

import https from 'node:https'
import { detailOnlyLogger } from '@/config/log4j'
import { BusinessError } from '@behind/utils'
import CronConfigRepository from '@/repository/CronConfigRepository'
import ShareRepository from '@/repository/ShareRepository'
import type { TmdbMetaColumn } from '@/schema/share/Share'

const HOST = 'api.themoviedb.org'
/** cron_config 表的 TMDB 配置键 */
const CONFIG_KEY = 'tmdb_config'
/** 配置内存缓存时长（tmdbGet 高频读，避免每次打 DB） */
const CONFIG_CACHE_MS = 5 * 60 * 1000
/** notFound 落库后多少天内不重查（避免空结果反复打 API） */
const NOT_FOUND_RETRY_MS = 7 * 24 * 3600 * 1000
/** 瞬时失败负缓存时长：TMDB/DB 故障期同标题 5 分钟内不重试（防每 PV 重打满额超时） */
const FAIL_RETRY_MS = 5 * 60 * 1000
/** 批量富化连续失败早停阈值（TMDB 宕机时快速返回而非拖满 limit×30s） */
const BATCH_EARLY_STOP = 3
/** 单条富化整体超时 */
const REQUEST_TIMEOUT_MS = 15000

/** tmdb_config 键的 JSON 结构 */
export interface TmdbConfig {
  /** v4 Bearer 访问令牌（主凭据，Authorization 头消费） */
  accessToken: string
  /** v3 API 密钥（备用，当前无消费方） */
  apiKey?: string
  /** CloudFront 固定直连 IP（本机 DNS 污染 workaround；缺失则直接走域名 DNS，生产不需要） */
  fixedIp?: string
}

/**
 * 剥「｜尾巴」+ 分辨率/来源噪声词（TMDB 查询净化与标题比对匹配的共享段，
 * 2026-09-04 抽出：原在 cleanTitle 与 panShareProber.cleanTitleForMatch 各复制一份靠人肉同步）
 */
export function stripReleaseNoise(raw: string): string {
  return raw
    .split('｜')[0]
    .replace(/[[【(（]?\s*(4K|8K|2K|1080[Pp]|720[Pp]|2160[Pp]|60帧|蓝光|高清|超清|中字|双语|特效字幕?|无水印|完整版|全集|网盘)\s*[\]】)）]?/g, ' ')
}

/** 标题净化：剥噪声后压缩空白，提高 TMDB 搜索命中率 */
function cleanTitle(raw: string): string {
  return stripReleaseNoise(raw).replace(/\s{2,}/g, ' ').trim()
}

interface TmdbSearchItem {
  id: number
  title?: string
  name?: string
  popularity?: number
  vote_average?: number
  release_date?: string
  first_air_date?: string
}

interface TmdbDetail {
  id: number
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  release_date?: string
  first_air_date?: string
  poster_path?: string | null
  backdrop_path?: string | null
  overview?: string
  vote_average?: number
  genres?: Array<{ id: number; name: string }>
}

/**
 * TMDB 详情响应 → 落库 TmdbMetaColumn 的字段映射（单一来源）
 *
 * 2026-09-04 工程化收敛：原在 enrichByTitle 内联 + titleMatcher.toMeta 复制两份，
 * 抽出共享；fallbackTitle 用于标题缺省（enrichByTitle 传原始标题，matcher 传空串）
 */
export function tmdbDetailToMeta(detail: TmdbDetail, type: 'movie' | 'tv', fallbackTitle = ''): TmdbMetaColumn {
  const releaseDate = detail.release_date || detail.first_air_date || null
  return {
    tmdbId: detail.id,
    mediaType: type,
    title: detail.title || detail.name || fallbackTitle,
    originalTitle: detail.original_title || detail.original_name || null,
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    posterPath: detail.poster_path ?? null,
    backdropPath: detail.backdrop_path ?? null,
    overview: detail.overview || '',
    voteAverage: detail.vote_average ?? null,
    genres: (detail.genres || []).map(g => g.name),
    retrievedAt: new Date().toISOString()
  }
}

export default class TmdbMetaService {
  /** 标题级单飞：同标题并发请求只打一次 API */
  private inflight = new Map<string, Promise<TmdbMetaColumn>>()
  /** 轻量 LRU 结果缓存（进程内，重启即失） */
  private cache = new Map<string, TmdbMetaColumn>()
  /** 瞬时失败负缓存（cleanTitle → 失败时间戳）：故障期防重复打满额超时请求 */
  private failCache = new Map<string, number>()
  /** 批量富化互斥：防止 admin 超时重试产生并发重叠批次 */
  private batchRunning = false
  /** cron_config 仓库（tmdb_config 键） */
  private configRepo = new CronConfigRepository()
  /** share 表访问走 repository（原直连 seq.models，2026-09-04 下沉） */
  private shareRepo = new ShareRepository()
  /** 配置内存缓存（tmdbGet 高频读；写接口清空） */
  private configCache: { value: TmdbConfig; at: number } | null = null

  /** 读取 TMDB 配置（cron_config 单一数据源，5min 内存缓存；未配置抛 400 指引接口） */
  async getConfig(): Promise<TmdbConfig> {
    if (this.configCache && Date.now() - this.configCache.at < CONFIG_CACHE_MS) return this.configCache.value
    const cfg = await this.peekConfig()
    if (!cfg.accessToken) {
      throw new BusinessError('TMDB accessToken 未配置，请 PUT /admin/share/tmdb-config 写入', 400)
    }
    this.configCache = { value: cfg, at: Date.now() }
    return cfg
  }

  /** 窥视当前配置（不抛错，未配置返回空结构；GET 接口用） */
  async peekConfig(): Promise<TmdbConfig> {
    const cfg = await this.configRepo.getJson<Partial<TmdbConfig>>(CONFIG_KEY, {})
    return { accessToken: '', ...cfg }
  }

  /** 写入 TMDB 配置（整体覆盖）并清内存缓存 */
  async setConfig(cfg: TmdbConfig): Promise<TmdbConfig> {
    await this.configRepo.setJson(CONFIG_KEY, cfg, 'TMDB 影视元数据配置（accessToken 主凭据 / apiKey 备用 / fixedIp DNS 污染 workaround）')
    this.configCache = null
    return cfg
  }

  /** 连通性测试：用当前配置请求 TMDB /3/configuration */
  async testConfig(): Promise<{ success: boolean; message: string; durationMs: number }> {
    const start = Date.now()
    try {
      await this.tmdbGet('/3/configuration')
      return { success: true, message: 'TMDB 连通正常', durationMs: Date.now() - start }
    } catch (e) {
      return { success: false, message: `TMDB 连通失败: ${(e as Error).message}`, durationMs: Date.now() - start }
    }
  }

  /**
   * TMDB GET（配置的 fixedIp 直连，失败回退常规 DNS 一次；fixedIp 未配则直接走域名）
   *
   * 2026-09-04 工程化收敛：从 private 转 public——titleMatcher 原复制了一份
   * 逐行相同的实现（含 token 缓存），现统一走本方法（凭据/缓存/回退单一来源）
   */
  async tmdbGet(apiPath: string, params: Record<string, string> = {}): Promise<any> {
    const url = new URL(apiPath, `https://${HOST}`)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)

    const cfg = await this.getConfig()
    const first = cfg.fixedIp || HOST

    const doRequest = (host: string) =>
      new Promise<any>((resolve, reject) => {
        const req = https.get(
          {
            host,
            path: url.pathname + url.search,
            servername: HOST,
            headers: { host: HOST, accept: 'application/json', authorization: `Bearer ${cfg.accessToken}` },
            timeout: REQUEST_TIMEOUT_MS
          },
          res => {
            let body = ''
            res.on('data', c => (body += c))
            res.on('end', () => {
              if (res.statusCode && res.statusCode >= 400)
                return reject(new Error(`TMDB ${res.statusCode}: ${body.slice(0, 200)}`))
              try {
                resolve(JSON.parse(body))
              } catch {
                reject(new Error(`非 JSON 响应: ${body.slice(0, 200)}`))
              }
            })
          }
        )
        req.on('timeout', () => req.destroy(new Error(`请求超时(${REQUEST_TIMEOUT_MS}ms)`)))
        req.on('error', reject)
      })

    try {
      return await doRequest(first)
    } catch (firstError) {
      if (first === HOST) throw firstError
      detailOnlyLogger.warn(`[TmdbMetaService] 固定 IP ${first} 失败，回退 DNS: ${(firstError as Error).message}`)
      return doRequest(HOST)
    }
  }

  /** 按标题富化（并发查 movie/tv，popularity 高者胜，再取详情） */
  async enrichByTitle(rawTitle: string): Promise<TmdbMetaColumn> {
    const title = cleanTitle(rawTitle)
    const notFound: TmdbMetaColumn = {
      tmdbId: 0,
      mediaType: 'movie',
      title: rawTitle,
      originalTitle: null,
      releaseDate: null,
      year: null,
      posterPath: null,
      backdropPath: null,
      overview: '',
      voteAverage: null,
      genres: [],
      notFound: true,
      retrievedAt: new Date().toISOString()
    }
    if (!title) return notFound

    const cached = this.cache.get(title)
    if (cached) return cached

    const existing = this.inflight.get(title)
    if (existing) return existing

    const task = (async () => {
      try {
        const [movie, tv] = await Promise.all([
          this.tmdbGet('/3/search/movie', { query: title, language: 'zh-CN', page: '1' }),
          this.tmdbGet('/3/search/tv', { query: title, language: 'zh-CN', page: '1' })
        ])

        const movieTop: TmdbSearchItem | null = movie.results?.[0] ?? null
        const tvTop: TmdbSearchItem | null = tv.results?.[0] ?? null
        const best =
          movieTop && tvTop
            ? (tvTop.popularity ?? 0) > (movieTop.popularity ?? 0)
              ? { item: tvTop, type: 'tv' as const }
              : { item: movieTop, type: 'movie' as const }
            : movieTop
              ? { item: movieTop, type: 'movie' as const }
              : tvTop
                ? { item: tvTop, type: 'tv' as const }
                : null
        if (!best) return notFound

        const detail: TmdbDetail = await this.tmdbGet(`/3/${best.type}/${best.item.id}`, { language: 'zh-CN' })
        const meta = tmdbDetailToMeta(detail, best.type, rawTitle)
        this.cache.set(title, meta)
        if (this.cache.size > 2000) {
          // 简单防膨胀：超限清掉最早一半
          const drop = [...this.cache.keys()].slice(0, 1000)
          for (const k of drop) this.cache.delete(k)
        }
        return meta
      } finally {
        this.inflight.delete(title)
      }
    })()

    this.inflight.set(title, task)
    return task
  }

  /** 判断是否需要（重新）富化：无 meta，或 notFound 已过重试期 */
  private needsEnrich(meta: TmdbMetaColumn | null | undefined): boolean {
    if (!meta) return true
    if (!meta.notFound) return false
    return Date.now() - new Date(meta.retrievedAt).getTime() > NOT_FOUND_RETRY_MS
  }

  /**
   * 惰性富化单条 share（fire-and-forget 场景用）：需要时查 TMDB 并写库。
   * 返回是否实际触发（便于调用方记日志）。
   */
  async enrichShareLazy(share: {
    id: string
    title: string
    fileTree?: { tree?: { name?: string } | null } | null
    tmdbMeta?: TmdbMetaColumn | null
  }): Promise<boolean> {
    if (!this.needsEnrich(share.tmdbMeta)) return false
    // 标题优先 share.title，回退文件树根名
    const title = share.title || share.fileTree?.tree?.name || ''
    if (!title) return false
    // 瞬时失败负缓存：TMDB/DB 故障期内同标题直接跳过，不打 API
    const failedAt = this.failCache.get(cleanTitle(title))
    if (failedAt && Date.now() - failedAt < FAIL_RETRY_MS) return false
    try {
      const meta = await this.enrichByTitle(title)
      // where 带标题快照：在途期间记录被改标题（含 enrichShareNow 重富化）则放弃写入，
      // 防旧标题 meta 晚到覆盖新结果
      const affected = await this.shareRepo.updateWhere(
        { tmdbMeta: meta },
        { id: share.id, title: share.title }
      )
      if (!affected) {
        detailOnlyLogger.warn(`[TmdbMetaService] 富化 ${share.id.slice(0, 8)} 放弃写库（标题已变更）`)
        return true
      }
      this.failCache.delete(cleanTitle(title))
      detailOnlyLogger.info(`[TmdbMetaService] 富化 ${share.id.slice(0, 8)} "${title}" → ${meta.notFound ? '未找到' : `${meta.title}(${meta.year})`}`)
      return true
    } catch (e) {
      this.failCache.set(cleanTitle(title), Date.now())
      if (this.failCache.size > 500) {
        const drop = [...this.failCache.keys()].slice(0, 250)
        for (const k of drop) this.failCache.delete(k)
      }
      detailOnlyLogger.error(`[TmdbMetaService] 富化失败 ${share.id.slice(0, 8)} "${title}": ${(e as Error).message}`)
      return false
    }
  }

  /**
   * 后台单条立即富化（同步 await，强制重查绕过 needsEnrich）。
   * 记录不存在抛 BusinessError 404；返回富化后的 meta（含 notFound 标记形态）。
   */
  async enrichShareNow(id: string): Promise<TmdbMetaColumn> {
    const share = (await this.shareRepo.findById(id)) as
      | { id: string; title: string; fileTree?: { tree?: { name?: string } | null } | null }
      | null
    if (!share) throw new BusinessError('分享不存在', 404)
    // 标题优先 share.title，回退文件树根名；空标题走 enrichByTitle 短路 notFound
    const title = share.title || share.fileTree?.tree?.name || ''
    // 强制重查：清进程内缓存/在途单飞，绕过 enrichByTitle 的 cache 短路（否则永远返回旧 meta）
    this.cache.delete(cleanTitle(title))
    this.inflight.delete(cleanTitle(title))
    const meta = await this.enrichByTitle(title)
    await this.shareRepo.update(share.id, { tmdbMeta: meta })
    detailOnlyLogger.info(`[TmdbMetaService] 立即富化 ${share.id.slice(0, 8)} "${title}" → ${meta.notFound ? '未找到' : `${meta.title}(${meta.year})`}`)
    return meta
  }

  /** 后台批量富化：扫 tmdbMeta 为空（含 notFound 过期）的记录，逐条处理；互斥 + 连续失败早停 */
  async batchEnrich(limit = 20): Promise<{ total: number; enriched: number; notFound: number; failed: number; earlyStopped: boolean }> {
    if (this.batchRunning) throw new BusinessError('批量富化进行中，请稍后再试', 409)
    this.batchRunning = true
    try {
      const rows = (await this.shareRepo.findNeedEnrichMeta(limit)) as Array<{
        id: string
        title: string
        fileTree: any
        tmdbMeta: TmdbMetaColumn | null
      }>

      const report = { total: rows.length, enriched: 0, notFound: 0, failed: 0, earlyStopped: false }
      let consecutiveFailures = 0
      for (const row of rows) {
        const ok = await this.enrichShareLazy(row)
        // enrichShareLazy 返回 false = 异常/空标题/负缓存命中（where 已保证 needsEnrich 恒 true）
        if (!ok) {
          report.failed++
          // 连续失败早停：TMDB 宕机时快速返回（负缓存命中虽也计 failed，但不打 API 秒回，不触发长等待）
          if (++consecutiveFailures >= BATCH_EARLY_STOP) {
            report.earlyStopped = true
            detailOnlyLogger.warn(`[TmdbMetaService] 批量富化连续 ${consecutiveFailures} 条失败，提前终止（已处理 ${report.enriched + report.notFound + report.failed}/${report.total}）`)
            break
          }
          continue
        }
        consecutiveFailures = 0
        // enrichShareLazy 后重读结果归类
        const fresh = (await this.shareRepo.findById(row.id)) as { tmdbMeta: TmdbMetaColumn | null } | null
        if (fresh?.tmdbMeta?.notFound) report.notFound++
        else if (fresh?.tmdbMeta) report.enriched++
        else report.failed++
      }
      return report
    } finally {
      this.batchRunning = false
    }
  }
}

export const tmdbMetaService = new TmdbMetaService()
