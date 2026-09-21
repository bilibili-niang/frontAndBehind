/**
 * RAWG Provider - 游戏元数据来源（2026-09-13）
 *
 * RAWG（rawg.io）是覆盖最全的游戏开放数据库（85 万+条目）：
 * - 免费档：key 免费，每月 20,000 次请求，无 key 注册即用
 * - key 申请：https://rawg.io/apidocs → 登录 → Get API Key
 * - key 配置：backend .env 的 RAWG_API_KEY（未配置时抛明确错误提示）
 *
 * ⚠️ 网络现状（2026-09-13 实测）：api.rawg.io 国内直连超时。与 Bangumi 同款解法：
 * 在 Cloudflare Workers 上建 api.rawg.io 反代，cron_config `rawg_config` 写 { host }
 * 即可切通，无需改代码。
 *
 * API：
 * - 搜索 GET /api/games?key=&search=&page_size=
 * - 详情 GET /api/games/{id}?key=
 * 输出归一化为 MetaSearchResultItem / TmdbMetaColumn，mediaType='game'。
 */
import { BusinessError } from '@behind/utils'
import { detailOnlyLogger } from '@/config/log4j'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import CronConfigRepository from '@/repository/CronConfigRepository'
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem, MetaSearchType } from './types'
import { buildSignedHeaders } from './proxySigner'

const OFFICIAL_HOST = 'https://api.rawg.io/api'
const CONFIG_KEY = 'rawg_config'
const CONFIG_CACHE_MS = 5 * 60 * 1000
const REQUEST_TIMEOUT_MS = 15000

const configRepo = new CronConfigRepository()
let hostCache: { value: string; at: number } | null = null

/** 解析上游域名：cron_config rawg_config.host（反代）优先，缺省官方域名，5min 缓存 */
async function resolveHost(): Promise<string> {
  if (hostCache && Date.now() - hostCache.at < CONFIG_CACHE_MS) return hostCache.value
  try {
    const cfg = await configRepo.getJson<{ host?: string }>(CONFIG_KEY, {})
    if (cfg.host) {
      hostCache = { value: cfg.host.replace(/\/+$/, ''), at: Date.now() }
      return hostCache.value
    }
  } catch {
    // 配置读失败按官方域名兜底，不让元数据查询被配置问题拖死
  }
  hostCache = { value: OFFICIAL_HOST, at: Date.now() }
  return OFFICIAL_HOST
}

interface RawgGame {
  id: number
  name: string
  name_original?: string
  released?: string | null
  background_image?: string | null
  rating?: number | null
  description_raw?: string
  genres?: Array<{ name: string }>
}

/** 解析 key：cron_config rawg_config.apiKey 优先（凭据单一数据源规范），env RAWG_API_KEY 兜底 */
async function resolveApiKey(): Promise<string> {
  try {
    const cfg = await configRepo.getJson<{ apiKey?: string }>(CONFIG_KEY, {})
    if (cfg.apiKey) return cfg.apiKey
  } catch {
    // 配置读失败走 env 兜底
  }
  const key = process.env.RAWG_API_KEY
  if (!key) {
    throw new BusinessError('RAWG API key 未配置：请到 rawg.io/apidocs 免费申请，写入 cron_config rawg_config.apiKey（或 env RAWG_API_KEY）', 400)
  }
  return key
}

async function rawgGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const host = await resolveHost()
  const url = new URL(`${host}${path}`)
  url.searchParams.set('key', await resolveApiKey())
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)

  let res: Response
  try {
    const signedHeaders = await buildSignedHeaders('GET', url.origin, url.pathname, url.searchParams)
    res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: signedHeaders })
  } catch (e) {
    // api.rawg.io 国内直连超时（2026-09-13 实测），给出可操作的指引而非裸 fetch failed
    throw new Error(
      `RAWG 上游不可达（${(e as Error).message}）。api.rawg.io 国内直连超时，请在 cron_config 的 rawg_config 配置反代 host`
    )
  }
  if (res.status === 401) throw new BusinessError('RAWG API key 无效，请检查 RAWG_API_KEY 配置', 502)
  if (!res.ok) throw new BusinessError(`RAWG 接口异常（HTTP ${res.status}）`, 502)
  return res.json() as Promise<T>
}

/** 评分统一换算：RAWG rating 0~5 星 → 站内 10 分制 */
const toTenScale = (rating?: number | null) =>
  rating != null ? Math.round(rating * 2 * 10) / 10 : null

const toMetaItem = (g: RawgGame): MetaSearchResultItem => ({
  externalId: g.id,
  source: 'game',
  mediaType: 'game',
  title: g.name,
  originalTitle: g.name_original ?? null,
  releaseDate: g.released ?? null,
  year: g.released ? Number(g.released.slice(0, 4)) || null : null,
  posterPath: g.background_image ?? null,
  overview: g.description_raw ?? '',
  voteAverage: toTenScale(g.rating),
  genres: (g.genres ?? []).map((x) => x.name)
})

export const gameProvider: MetaProvider = {
  source: 'game',

  async search(query: string, _type: MetaSearchType, page: number): Promise<MetaSearchResult> {
    const data = await rawgGet<{ results: RawgGame[]; count: number }>('/api/games', {
      search: query,
      page_size: '10',
      page: String(page)
    })
    const results: MetaSearchResultItem[] = (data.results ?? []).map((g) => ({
      externalId: g.id,
      source: 'game',
      mediaType: 'game',
      title: g.name,
      originalTitle: null,
      releaseDate: g.released ?? null,
      year: g.released ? Number(g.released.slice(0, 4)) || null : null,
      posterPath: g.background_image ?? null,
      overview: '',
      voteAverage: toTenScale(g.rating),
      genres: (g.genres ?? []).map((x) => x.name)
    }))
    return {
      results,
      totalResults: data.count ?? results.length,
      totalPages: Math.ceil((data.count ?? 0) / 10) || 1
    }
  },

  async fetchDetail(externalId: number): Promise<TmdbMetaColumn> {
    const g = await rawgGet<RawgGame>(`/api/games/${externalId}`, {})
    const year = g.released ? Number(g.released.slice(0, 4)) || null : null
    detailOnlyLogger.trace(`[GameProvider] RAWG 详情 ${externalId} → ${g.name}`)
    return {
      tmdbId: g.id,
      source: 'game',
      mediaType: 'game',
      title: g.name,
      originalTitle: g.name_original ?? null,
      releaseDate: g.released ?? null,
      year,
      posterPath: g.background_image ?? null,
      backdropPath: null,
      overview: g.description_raw ?? '',
      voteAverage: toTenScale(g.rating),
      genres: (g.genres ?? []).map((x) => x.name),
      retrievedAt: new Date().toISOString()
    }
  }
}
