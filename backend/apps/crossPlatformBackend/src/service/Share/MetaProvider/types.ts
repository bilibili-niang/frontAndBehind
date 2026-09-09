/**
 * MetaProvider - 影视元数据来源 Provider 契约（2026-09-09 多来源改造）
 *
 * 手动匹配从「仅 TMDB」泛化为多来源（tmdb / bangumi）：
 * 各来源实现 search + fetchDetail 两个能力，输出统一的归一化结构；
 * 落库形态复用 TmdbMetaColumn（JSON 列，source 字段区分来源，tmdbId 字段语义扩为外部平台 ID）。
 */
import type { TmdbMetaColumn, TmdbMetaSource } from '@/schema/share/Share'

/** 归一化搜索结果项（各 Provider 统一输出，供手动匹配弹窗渲染） */
export interface MetaSearchResultItem {
  /** 外部平台 ID（TMDB id / Bangumi 条目 id） */
  externalId: number
  source: TmdbMetaSource
  mediaType: 'movie' | 'tv'
  title: string
  originalTitle: string | null
  releaseDate: string | null
  year: number | null
  /** 海报：TMDB 为相对路径，其他平台为完整 URL */
  posterPath: string | null
  overview: string
  voteAverage: number | null
  genres: string[]
}

export interface MetaSearchResult {
  results: MetaSearchResultItem[]
  totalResults: number
  totalPages: number
}

/** 元数据 Provider：搜索给弹窗选，详情给绑定落库 */
export interface MetaProvider {
  readonly source: TmdbMetaSource
  /** 关键词搜索；type 仅区分 movie/tv 的来源消费（如 Bangumi 忽略） */
  search(query: string, type: 'movie' | 'tv', page: number): Promise<MetaSearchResult>
  /** 按 ID 取详情，输出落库形态（含 source 标记） */
  fetchDetail(externalId: number, type: 'movie' | 'tv'): Promise<TmdbMetaColumn>
}
