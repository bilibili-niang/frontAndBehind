/**
 * TMDB Service - 影视元数据搜刮
 *
 * Story: 4.1-tmdb-service-and-cache
 *
 * API: https://developer.themoviedb.org/reference/intro/getting-started
 * 配额：1000 次/天（免费 API key）
 *
 * 缓存：内存 LRU（24h TTL）
 * 限流：用户级 60 次/小时
 */

import axios from 'axios'
import type { ShareScrapedData } from '@/schema/share/ShareScrapedData'
import { withRetry } from '@/utils/seo'

/** TMDB 重试配置：仅 5xx / 网络错误重试；429 不重试避免触发配额上限 */
const tmdbRetryOptions = {
  maxRetries: 2,
  initialDelayMs: 800,
  maxDelayMs: 5000,
  factor: 4,
  shouldRetry: (err: unknown) => {
    const status = (err as any)?.response?.status
    // 429 / 4xx 不重试；5xx / 网络错 重试
    if (status && status >= 400 && status < 500) return false
    return true
  },
  onRetry: (attempt: number, err: unknown) => {
    console.warn(`[TmdbService] 第 ${attempt} 次重试:`, (err as any)?.message)
  }
}

const TMDB_API_KEY = process.env.TMDB_API_KEY || ''
const TMDB_BASE = 'https://api.themoviedb.org/3'
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p'

interface CacheEntry<T> {
  data: T
  expires: number
}

class TmdbService {
  private cache = new Map<string, CacheEntry<any>>()
  private userRateLimit = new Map<string, { count: number; resetAt: number }>()

  private setCache<T>(key: string, data: T, ttlMs = 24 * 60 * 60 * 1000) {
    this.cache.set(key, { data, expires: Date.now() + ttlMs })
  }

  private getCache<T>(key: string): T | null {
    const entry = this.cache.get(key)
    if (!entry) return null
    if (Date.now() > entry.expires) {
      this.cache.delete(key)
      return null
    }
    return entry.data
  }

  private checkRateLimit(userId: string, maxPerHour = 60): boolean {
    const now = Date.now()
    const record = this.userRateLimit.get(userId)
    if (!record || now > record.resetAt) {
      this.userRateLimit.set(userId, { count: 1, resetAt: now + 60 * 60 * 1000 })
      return true
    }
    if (record.count >= maxPerHour) return false
    record.count++
    return true
  }

  /**
   * 按标题搜刮影视详情
   * 优先电影，回退 TV 剧集
   */
  async scrape(title: string, year?: number, userId = 'anonymous'): Promise<ShareScrapedData | null> {
    if (!TMDB_API_KEY) {
      console.warn('[TmdbService] TMDB_API_KEY 未配置，搜刮功能不可用')
      return null
    }

    if (!this.checkRateLimit(userId)) {
      throw new Error('搜刮配额已用完，请稍后再试')
    }

    const cacheKey = `tmdb:${title}:${year || 'any'}`
    const cached = this.getCache<ShareScrapedData | null>(cacheKey)
    if (cached !== null) return cached

    try {
      // 1. 搜索电影（含重试）
      const movieResult = await withRetry(() => this.search(title, 'movie', year), tmdbRetryOptions)
      if (movieResult) {
        const detail = await withRetry(() => this.getMovieDetail(movieResult.id), tmdbRetryOptions)
        this.setCache(cacheKey, detail)
        return detail
      }

      // 2. 搜索 TV（含重试）
      const tvResult = await withRetry(() => this.search(title, 'tv', year), tmdbRetryOptions)
      if (tvResult) {
        const detail = await withRetry(() => this.getTvDetail(tvResult.id), tmdbRetryOptions)
        this.setCache(cacheKey, detail)
        return detail
      }

      // 3. 未找到
      this.setCache(cacheKey, null, 60 * 60 * 1000) // 1h 短期缓存 null
      return null
    } catch (e: any) {
      console.error('[TmdbService] scrape 重试后仍失败:', e?.message)
      throw e  // 不再吞错，让 Controller 返 500
    }
  }

  private async search(title: string, mediaType: 'movie' | 'tv', year?: number) {
    const params: Record<string, string> = {
      api_key: TMDB_API_KEY,
      query: title,
      language: 'zh-CN',
      include_adult: 'false'
    }
    if (year) {
      params.year = String(year)
      if (mediaType === 'tv') params.first_air_date_year = String(year)
    }
    const res = await axios.get(`${TMDB_BASE}/search/${mediaType}`, { params, timeout: 10000 })
    return res.data?.results?.[0] || null
  }

  private async getMovieDetail(id: number): Promise<ShareScrapedData> {
    const res = await axios.get(`${TMDB_BASE}/movie/${id}`, {
      params: { api_key: TMDB_API_KEY, language: 'zh-CN', append_to_response: 'credits' },
      timeout: 10000
    })
    const m = res.data
    return {
      tmdbId: m.id,
      mediaType: 'movie',
      title: m.title,
      originalTitle: m.original_title,
      poster: m.poster_path ? `${TMDB_IMAGE_BASE}/w500${m.poster_path}` : null,
      backdrop: m.backdrop_path ? `${TMDB_IMAGE_BASE}/original${m.backdrop_path}` : null,
      score: m.vote_average,
      year: m.release_date ? new Date(m.release_date).getFullYear() : undefined,
      runtime: m.runtime,
      overview: m.overview,
      genres: m.genres?.map((g: any) => g.name) || [],
      director: m.credits?.crew?.find((c: any) => c.job === 'Director')?.name,
      cast: m.credits?.cast?.slice(0, 10).map((c: any) => c.name) || [],
      releaseDate: m.release_date
    }
  }

  private async getTvDetail(id: number): Promise<ShareScrapedData> {
    const res = await axios.get(`${TMDB_BASE}/tv/${id}`, {
      params: { api_key: TMDB_API_KEY, language: 'zh-CN', append_to_response: 'credits' },
      timeout: 10000
    })
    const t = res.data
    return {
      tmdbId: t.id,
      mediaType: 'tv',
      title: t.name,
      originalTitle: t.original_name,
      poster: t.poster_path ? `${TMDB_IMAGE_BASE}/w500${t.poster_path}` : null,
      backdrop: t.backdrop_path ? `${TMDB_IMAGE_BASE}/original${t.backdrop_path}` : null,
      score: t.vote_average,
      year: t.first_air_date ? new Date(t.first_air_date).getFullYear() : undefined,
      runtime: t.episode_run_time?.[0],
      overview: t.overview,
      genres: t.genres?.map((g: any) => g.name) || [],
      director: t.created_by?.[0]?.name,
      cast: t.credits?.cast?.slice(0, 10).map((c: any) => c.name) || [],
      releaseDate: t.first_air_date
    }
  }

  /** 清空缓存（管理用） */
  clearCache() {
    this.cache.clear()
    this.userRateLimit.clear()
  }
}

export const tmdbService = new TmdbService()