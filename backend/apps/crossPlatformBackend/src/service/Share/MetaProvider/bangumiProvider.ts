/**
 * bangumiProvider - Bangumi (bgm.tv) 条目元数据 Provider（2026-09-09 多来源改造新增）
 *
 * 动漫/三次元条目的中文元数据源，补 TMDB 对 ACG 内容（OVA/剧场版/特典/中文别名）收录不足：
 * - 完全免费无 key，匿名即可读；官方拒绝默认 UA，必须带自定义 User-Agent
 * - 搜索 POST /v0/search/subjects（filter type：2=动画 6=三次元）
 * - 详情 GET /v0/subjects/:id（含 rating.score / tags / infobox）
 * - 海报 lain.bgm.tv 与 API 同域封锁，完整 URL 由前端直连或未来随反代域名走
 *
 * ⚠️ 网络现状（2026-09-09 实测）：bgm.tv 全域被 GFW 封锁（大陆公共 DNS 缓存被污染 + 真实 IP
 * TCP 全端口超时），本地与腾讯云生产均无法直连。上游域名走 cron_config `bangumi_config`
 * （{ host }），在 Cloudflare Workers 上建 api.bgm.tv 反代（如 bgm.fight4beauty.com）后
 * PUT 配置即可切通，无需改代码。
 */
import { detailOnlyLogger } from '@/config/log4j'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import CronConfigRepository from '@/repository/CronConfigRepository'
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem } from './types'
import { buildSignedHeaders } from './proxySigner'

/** 官方上游（国内被封锁，仅作缺省值） */
const OFFICIAL_HOST = 'https://api.bgm.tv'
/** cron_config 表的 Bangumi 配置键（{ host?: string }，反代域名覆盖） */
const CONFIG_KEY = 'bangumi_config'
const CONFIG_CACHE_MS = 5 * 60 * 1000
/** Bangumi 要求自定义 UA（默认 UA/空 UA 会被拒绝） */
const USER_AGENT = 'superutils-share-admin/1.0'
const REQUEST_TIMEOUT_MS = 15000
/** 搜索过滤：1=书籍（漫画/轻小说，2026-10-09 书籍匹配解锁）2=动画 6=三次元（真人剧/电影） */
const SEARCH_SUBJECT_TYPES = [1, 2, 6]
const SEARCH_PAGE_SIZE = 20

const configRepo = new CronConfigRepository()
let hostCache: { value: string; at: number } | null = null

/** 解析上游域名：cron_config bangumi_config.host（反代）优先，缺省官方域名，5min 缓存 */
async function resolveHost(): Promise<string> {
  if (hostCache && Date.now() - hostCache.at < CONFIG_CACHE_MS) return hostCache.value
  try {
    const cfg = await configRepo.getJson<{ host?: string }>(CONFIG_KEY, {})
    if (cfg.host) {
      hostCache = { value: cfg.host.replace(/\/+$/, ''), at: Date.now() }
      return hostCache.value
    }
  } catch {
    // 配置读失败（如 DB 抖动）按官方域名兜底，不让元数据查询被配置问题拖死
  }
  hostCache = { value: OFFICIAL_HOST, at: Date.now() }
  return OFFICIAL_HOST
}

/** 写入反代域名（供后续管理端配置接口调用；进程内立即生效） */
export function setBangumiHostCache(host: string): void {
  hostCache = { value: host.replace(/\/+$/, ''), at: Date.now() }
}

/** Bangumi 条目（v0 接口字段，搜索与详情共用子集） */
interface BangumiSubject {
  id: number
  name: string
  name_cn?: string | null
  date?: string | null
  images?: { large?: string; common?: string; medium?: string } | null
  summary?: string
  rating?: { score?: number } | null
  platform?: string | null
  type?: number
  tags?: Array<{ name: string; count?: number }>
}

async function bangumiRequest(method: 'get' | 'post', path: string, body?: unknown): Promise<any> {
  const host = await resolveHost()
  let res: Response
  try {
    const httpMethod = method === 'post' ? 'POST' : 'GET'
    // 反代签名只覆盖 method/path/query/ts（POST body 不签——TLS 保护 + Worker 必原样转发）
    const signedHeaders = await buildSignedHeaders(httpMethod, host, path, new URLSearchParams())
    res = await fetch(`${host}${path}`, {
      method: httpMethod,
      headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': USER_AGENT, ...signedHeaders },
      body: method === 'post' ? JSON.stringify(body ?? {}) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
  } catch (e) {
    // bgm.tv 国内被 GFW 封锁（2026-09-09 实测），直连必失败；给出可操作的指引而非裸 fetch failed
    throw new Error(
      `Bangumi 上游不可达（${(e as Error).message}）。bgm.tv 国内被封锁，请在 cron_config 的 bangumi_config 配置反代 host`
    )
  }
  const text = await res.text()
  if (!res.ok) throw new Error(`Bangumi ${res.status}: ${text.slice(0, 200)}`)
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Bangumi 非 JSON 响应: ${text.slice(0, 200)}`)
  }
}

/** mediaType 归一：bgm type=1（书籍：漫画/轻小说/公式书等）→ book（先行判定——书名含「剧场版」
 *  等关键词也不得误判影视）；其余按 剧场版/映画/电影 关键词判 movie，剩余（TV/OVA/Web/三次元）归 tv */
function detectMediaType(subject: BangumiSubject): 'movie' | 'tv' | 'book' {
  if (subject.type === 1) return 'book'
  return /剧场版|映画|电影|movie/i.test(`${subject.platform || ''} ${subject.name_cn || ''} ${subject.name}`)
    ? 'movie'
    : 'tv'
}

function toMeta(subject: BangumiSubject, fallbackTitle = ''): TmdbMetaColumn {
  const releaseDate = subject.date || null
  return {
    tmdbId: subject.id,
    source: 'bangumi',
    mediaType: detectMediaType(subject),
    title: subject.name_cn || subject.name || fallbackTitle,
    originalTitle: subject.name_cn ? subject.name : null,
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    posterPath: rewriteImageHost(subject.images?.large || subject.images?.common || subject.images?.medium || null),
    backdropPath: null,
    overview: subject.summary || '',
    voteAverage: subject.rating?.score ?? null,
    genres: (subject.tags || []).slice(0, 4).map(t => t.name),
    retrievedAt: new Date().toISOString()
  }
}

function toSearchItem(subject: BangumiSubject): MetaSearchResultItem {
  const releaseDate = subject.date || null
  return {
    externalId: subject.id,
    source: 'bangumi',
    mediaType: detectMediaType(subject),
    title: subject.name_cn || subject.name || '',
    originalTitle: subject.name_cn ? subject.name : null,
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    posterPath: rewriteImageHost(subject.images?.large || subject.images?.common || subject.images?.medium || null),
    overview: subject.summary || '',
    voteAverage: subject.rating?.score ?? null,
    genres: (subject.tags || []).slice(0, 4).map(t => t.name)
  }
}

/**
 * 替换 bangumi 图片域 lain.bgm.tv → lain.fight4beauty.com（§5.2 落地，2026-09-21）
 *
 * API 走 bgm 反代已通，但**图片 CDN 域 lain.bgm.tv**仍是被墙域——前端 `<img>` 直连会裂图。
 * bgm-proxy Worker 已扩展 HOST_UPSTREAM 支持 lain.fight4beauty.com 主机名分流到 lain.bgm.tv；
 * provider 在出口处把 posterPath/backdropPath 域名改写，前端即可走反代加载图片。
 *
 * 改写策略：
 * - **host 边界正则**：要求 `lain.bgm.tv` 前为 `/` 或 `:`（host 起始或协议分隔），
 *   后跟 host 结束符 `/` `?` `#` 或字符串结尾——避免 `lain.bgm.tv.attacker.com` 这类
 *   子串误替换
 * - null 透传
 * - 已替换的不重复替换（幂等：第二次调用 no-op，因 lookahead 不再匹配）
 */
export function rewriteImageHost(url: string | null | undefined): string | null {
  if (!url) return null
  // ([/:])lain\.bgm\.tv(?=[/?#]|$) — 前边界 `/` 或 `:`（host 前缀），后边界 lookahead
  return url.replace(/([/:])lain\.bgm\.tv(?=[/?#]|$)/g, '$1lain.fight4beauty.com')
}

export const bangumiProvider: MetaProvider = {
  source: 'bangumi',

  async search(query, _type, page): Promise<MetaSearchResult> {
    const data = await bangumiRequest('post', '/v0/search/subjects', {
      keyword: query,
      filter: { type: SEARCH_SUBJECT_TYPES },
      limit: SEARCH_PAGE_SIZE,
      offset: (Math.max(1, page) - 1) * SEARCH_PAGE_SIZE
    })
    const subjects: BangumiSubject[] = data.data || []
    const total: number = data.total || 0
    detailOnlyLogger.debug(`[bangumiProvider] 搜索 "${query}" page=${page} → ${subjects.length}/${total}`)
    return {
      results: subjects.map(toSearchItem),
      totalResults: total,
      totalPages: Math.ceil(total / SEARCH_PAGE_SIZE)
    }
  },

  async fetchDetail(externalId, _type): Promise<TmdbMetaColumn> {
    const subject: BangumiSubject = await bangumiRequest('get', `/v0/subjects/${externalId}`)
    return toMeta(subject)
  }
}
