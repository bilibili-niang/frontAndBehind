/**
 * MetaProvider 注册表（2026-09-09 多来源改造）
 *
 * 手动匹配的来源路由入口：controller → MetaMatchService → getMetaProvider(source)。
 * 新增来源时实现 MetaProvider 接口并注册进 providers 即可（如后续接 OMDb/TVMaze）。
 */
import { BusinessError } from '@behind/utils'
import type { TmdbMetaSource } from '@/schema/share/Share'
import { anilistProvider } from './anilistProvider'
import { bangumiProvider } from './bangumiProvider'
import { gameProvider } from './gameProvider'
import { googleBooksMetaProvider } from './googlebooksMetaProvider'
import { tmdbProvider } from './tmdbProvider'
import { youkuMetaProvider } from './youkuMetaProvider'
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem, SearchableMetaSource } from './types'

/** 全部已注册 Provider（searchAll 全平台并行搜索遍历用；键为可搜索来源，custom 不在列） */
export const providers: Record<SearchableMetaSource, MetaProvider> = {
  tmdb: tmdbProvider,
  anilist: anilistProvider,
  bangumi: bangumiProvider,
  game: gameProvider,
  // 0922 T4.4：书籍（Google Books，volumeId 哈希落 tmdbId，详情走缓存反查）
  googlebooks: googleBooksMetaProvider,
  // 2026-10-03：国内源（优酷影视库，showId 哈希落 tmdbId，详情走缓存反查；免登录免签名）
  youku: youkuMetaProvider
}

/** 来源白名单校验（controller 查询参数/请求体用；custom 仅用于自定义绑定接口，不在此列） */
export const isMetaSource = (value: unknown): value is SearchableMetaSource =>
  value === 'tmdb' || value === 'anilist' || value === 'bangumi' || value === 'game' || value === 'googlebooks' || value === 'youku'

/** 按来源取 Provider；未传兜底 tmdb（历史调用兼容），非法值抛 400 */
export function getMetaProvider(source?: string | null): MetaProvider {
  if (source == null || source === '') return providers.tmdb
  if (!isMetaSource(source)) throw new BusinessError('未知元数据来源，必须为 tmdb / anilist / bangumi / game / googlebooks / youku', 400)
  return providers[source]
}

export type { MetaProvider, MetaSearchResult, MetaSearchResultItem, SearchableMetaSource }
