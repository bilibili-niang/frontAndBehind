/**
 * RAWG Provider - 游戏元数据来源（2026-09-13）
 *
 * RAWG（rawg.io）是覆盖最全的游戏开放数据库（85 万+条目）：
 * - 免费档：key 免费，每月 20,000 次请求，无地域封锁
 * - key 申请：https://rawg.io/apidocs → 注册 → 拿 API key
 * - key 配置：backend .env 的 RAWG_API_KEY（未配置时抛明确错误提示）
 *
 * API：
 * - 搜索 GET /api/games?key=&search=&page_size=
 * - 详情 GET /api/games/{id}?key=
 * 输出归一化为 MetaSearchResultItem / TmdbMetaColumn，mediaType='game'。
 */
import { BusinessError } from '@behind/utils'
import { detailOnlyLogger } from '@/config/log4j'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem, MetaSearchType } from './types'

const API_BASE = 'https://api.rawg.io/api'
const REQUEST_TIMEOUT_MS = 15000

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

const apiKey = () => {
  const key = process.env.RAWG_API_KEY
  if (!key) {
    throw new BusinessError('RAWG API key 未配置：请到 rawg.io/apidocs 免费申请，并写入 backend .env 的 RAWG_API_KEY', 400)
  }
  return key
}

async function rawgGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${API_BASE}${path}`)
  url.searchParams.set('key', apiKey())
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)

  const res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (res.status === 401) throw new BusinessError('RAWG API key 无效，请检查 RAWG_API_KEY 配置', 502)
  if (!res.ok) throw new BusinessError(`RAWG 接口异常（HTTP ${res.status}）`, 502)
  return res.json() as Promise<T>
}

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
  // RAWG rating 为 0~5 星制，换算为站内 10 分制
  voteAverage: g.rating != null ? Math.round(g.rating * 2 * 10) / 10 : null,
  genres: (g.genres ?? []).map((x) => x.name)
})

export const gameProvider: MetaProvider = {
  source: 'game',

  async search(query: string, _type: MetaSearchType, page: number): Promise<MetaSearchResult> {
    const data = await rawgGet<{ results: RawgGame[]; count: number }>('/games', {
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
      voteAverage: g.rating != null ? Math.round(g.rating * 2 * 10) / 10 : null,
      genres: (g.genres ?? []).map((x) => x.name)
    }))
    return {
      results,
      totalResults: data.count ?? results.length,
      totalPages: Math.ceil((data.count ?? 0) / 10) || 1
    }
  },

  async fetchDetail(externalId: number): Promise<TmdbMetaColumn> {
    const g = await rawgGet<RawgGame>(`/games/${externalId}`, {})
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
      voteAverage: g.rating != null ? Math.round(g.rating * 2 * 10) / 10 : null,
      genres: (g.genres ?? []).map((x) => x.name),
      retrievedAt: new Date().toISOString()
    }
  }
}
