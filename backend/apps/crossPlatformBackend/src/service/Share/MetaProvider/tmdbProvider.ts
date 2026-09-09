/**
 * tmdbProvider - TMDB 来源 Provider（2026-09-09 从 TmdbMetaService.searchTmdb 泛化迁出）
 *
 * HTTP/凭据/缓存/固定 IP 直连全部复用 TmdbMetaService.tmdbGet（单一来源），
 * 详情转落库形态复用 tmdbDetailToMeta；本文件只做搜索结果归一化。
 */
import { tmdbDetailToMeta, tmdbMetaService } from '@/service/Share/TmdbMetaService'
import type { MetaProvider, MetaSearchResult } from './types'

export const tmdbProvider: MetaProvider = {
  source: 'tmdb',

  async search(query, type, page): Promise<MetaSearchResult> {
    const data = await tmdbMetaService.tmdbGet(`/3/search/${type}`, {
      query,
      language: 'zh-CN',
      page: String(page)
    })

    const results = (data.results || []).map((item: any) => ({
      externalId: item.id,
      source: 'tmdb' as const,
      mediaType: type,
      title: item.title || item.name || '',
      originalTitle: item.original_title || item.original_name || null,
      releaseDate: item.release_date || item.first_air_date || null,
      year: item.release_date?.slice(0, 4) || item.first_air_date?.slice(0, 4) || null,
      posterPath: item.poster_path ?? null,
      overview: item.overview || '',
      voteAverage: item.vote_average ?? null,
      genres: [] // 搜索接口不返回 genres，需调详情接口补充
    }))

    return {
      results,
      totalResults: data.total_results || 0,
      totalPages: data.total_pages || 0
    }
  },

  async fetchDetail(externalId, type) {
    const detail = await tmdbMetaService.tmdbGet(`/3/${type}/${externalId}`, { language: 'zh-CN' })
    return tmdbDetailToMeta(detail, type)
  }
}
