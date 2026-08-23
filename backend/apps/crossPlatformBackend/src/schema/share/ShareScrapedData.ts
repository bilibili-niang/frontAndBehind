/**
 * 分享搜刮数据结构（TMDB 搜刮结果）
 *
 * Story: 1-2-schema-model (Share.scrapedData JSON 字段类型)
 */

export interface ShareScrapedData {
  tmdbId?: number
  mediaType?: 'movie' | 'tv'
  title?: string
  originalTitle?: string
  poster?: string
  backdrop?: string
  score?: number
  year?: number
  runtime?: number
  cast?: string[]
  director?: string
  overview?: string
  genres?: string[]
  releaseDate?: string
}