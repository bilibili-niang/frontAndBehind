/**
 * TmdbMeta Service - TMDB 影视元数据富化
 *
 * 背景：2026-09-03 标题富化。share.title 查 TMDB（/3/search/movie + /3/search/tv）
 * 拿海报/简介/评分/类型，落 share.tmdbMeta（JSON 列，见 schema TmdbMetaColumn）。
 *
 * 网络方案（同 .temp/tmdb-demo/tmdb-demo.ts，已验证）：本机 DNS 解析 api.themoviedb.org
 * 被污染，用 CloudFront 固定 IP 直连（servername/Host 头保持域名，TLS 校验正常）；
 * 固定 IP 失败时回退一次常规 DNS 请求（生产腾讯云出口 DNS 正常）。
 * 凭据：env TMDB_TOKEN 优先，回退读 .docs/tmdb信息.md（随仓库部署，开箱即用）。
 */

import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import seq from '@/config/db'
import { detailOnlyLogger } from '@/config/log4j'
import { BusinessError } from '@behind/utils'
import type { TmdbMetaColumn } from '@/schema/share/Share'

const HOST = 'api.themoviedb.org'
/** CloudFront 真实 IP（2026-09-03 验证可用）；失效时换 dns.google 查 A 记录，或 env TMDB_IP 覆盖 */
const FIXED_IP = process.env.TMDB_IP ?? '18.161.156.100'
/** notFound 落库后多少天内不重查（避免空结果反复打 API） */
const NOT_FOUND_RETRY_MS = 7 * 24 * 3600 * 1000
/** 单条富化整体超时 */
const REQUEST_TIMEOUT_MS = 15000

/** 凭据：env 优先，回退读仓库根 .docs/tmdb信息.md（仅本地 dev；生产 CI 只部署 backend/，须配 TMDB_TOKEN） */
function loadCreds(): { accessToken: string } {
  if (process.env.TMDB_TOKEN) return { accessToken: process.env.TMDB_TOKEN }
  // dev/脚本 cwd = backend/apps/crossPlatformBackend，上三级即仓库根
  const docPath = path.resolve(process.cwd(), '../../../.docs/tmdb信息.md')
  const doc = fs.readFileSync(docPath, 'utf8')
  const accessToken = doc.match(/访问令牌:\s*\r?\n\s*(\S+)/)?.[1]
  if (!accessToken) throw new Error(`${docPath} 解析访问令牌失败`)
  return { accessToken }
}

/** 标题净化：去「｜尾巴」与分辨率/来源噪声词，提高 TMDB 搜索命中率 */
function cleanTitle(raw: string): string {
  return raw
    .split('｜')[0]
    .replace(/[[【(（]?\s*(4K|8K|2K|1080[Pp]|720[Pp]|2160[Pp]|60帧|蓝光|高清|超清|中字|双语|特效字幕?|无水印|完整版|全集|网盘)\s*[\]】)）]?/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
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

export default class TmdbMetaService {
  /** 标题级单飞：同标题并发请求只打一次 API */
  private inflight = new Map<string, Promise<TmdbMetaColumn>>()
  /** 轻量 LRU 结果缓存（进程内，重启即失） */
  private cache = new Map<string, TmdbMetaColumn>()

  /** TMDB GET（固定 IP 直连，失败回退常规 DNS 一次） */
  private async tmdbGet(apiPath: string, params: Record<string, string> = {}): Promise<any> {
    const url = new URL(apiPath, `https://${HOST}`)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)

    const doRequest = (host: string) =>
      new Promise<any>((resolve, reject) => {
        const req = https.get(
          {
            host,
            path: url.pathname + url.search,
            servername: HOST,
            headers: { host: HOST, accept: 'application/json', authorization: `Bearer ${loadCreds().accessToken}` },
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
      return await doRequest(FIXED_IP)
    } catch (firstError) {
      detailOnlyLogger.warn(`[TmdbMetaService] 固定 IP ${FIXED_IP} 失败，回退 DNS: ${(firstError as Error).message}`)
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
        const releaseDate = detail.release_date || detail.first_air_date || null
        const meta: TmdbMetaColumn = {
          tmdbId: detail.id,
          mediaType: best.type,
          title: detail.title || detail.name || rawTitle,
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
    try {
      const meta = await this.enrichByTitle(title)
      await (seq.models.Share as any).update({ tmdbMeta: meta }, { where: { id: share.id } })
      detailOnlyLogger.info(`[TmdbMetaService] 富化 ${share.id.slice(0, 8)} "${title}" → ${meta.notFound ? '未找到' : `${meta.title}(${meta.year})`}`)
      return true
    } catch (e) {
      detailOnlyLogger.error(`[TmdbMetaService] 富化失败 ${share.id.slice(0, 8)} "${title}": ${(e as Error).message}`)
      return false
    }
  }

  /**
   * 后台单条立即富化（同步 await，强制重查绕过 needsEnrich）。
   * 记录不存在抛 BusinessError 404；返回富化后的 meta（含 notFound 标记形态）。
   */
  async enrichShareNow(id: string): Promise<TmdbMetaColumn> {
    const share = (await (seq.models.Share as any).findByPk(id)) as
      | { id: string; title: string; fileTree?: { tree?: { name?: string } | null } | null }
      | null
    if (!share) throw new BusinessError('分享不存在', 404)
    // 标题优先 share.title，回退文件树根名；空标题走 enrichByTitle 短路 notFound
    const title = share.title || share.fileTree?.tree?.name || ''
    const meta = await this.enrichByTitle(title)
    await (seq.models.Share as any).update({ tmdbMeta: meta }, { where: { id: share.id } })
    detailOnlyLogger.info(`[TmdbMetaService] 立即富化 ${share.id.slice(0, 8)} "${title}" → ${meta.notFound ? '未找到' : `${meta.title}(${meta.year})`}`)
    return meta
  }

  /** 后台批量富化：扫 tmdbMeta 为空（含 notFound 过期）的记录，逐条处理 */
  async batchEnrich(limit = 20): Promise<{ total: number; enriched: number; notFound: number; failed: number }> {
    const rows = (await (seq.models.Share as any).findAll({
      where: { tmdbMeta: null },
      limit,
      order: [['createdAt', 'DESC']]
    })) as Array<{ id: string; title: string; fileTree: any; tmdbMeta: TmdbMetaColumn | null }>

    const report = { total: rows.length, enriched: 0, notFound: 0, failed: 0 }
    for (const row of rows) {
      const ok = await this.enrichShareLazy(row)
      if (!ok) continue
      if (row.tmdbMeta === null) {
        // enrichShareLazy 后重读结果归类
        const fresh = (await (seq.models.Share as any).findByPk(row.id)) as { tmdbMeta: TmdbMetaColumn | null } | null
        if (fresh?.tmdbMeta?.notFound) report.notFound++
        else if (fresh?.tmdbMeta) report.enriched++
        else report.failed++
      }
    }
    return report
  }
}

export const tmdbMetaService = new TmdbMetaService()
