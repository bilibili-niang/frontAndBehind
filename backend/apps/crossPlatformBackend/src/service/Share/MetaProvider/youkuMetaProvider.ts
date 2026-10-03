/**
 * youkuMetaProvider - 优酷影视库手动匹配 Provider（2026-10-03 国内源补充）
 *
 * 背景：TMDB/Bangumi 对国产综艺/剧集（乘风破浪的姐姐全系列、国产网剧等）覆盖缺口大，
 * 库内 5371 条 notFound 条目多为国内内容。国内平台检索接口实测矩阵（.temp/douban-poc/readme.md）：
 * 豆瓣（key 封禁/登录墙）、B 站（强制登录）、腾讯/爱奇艺/芒果（签名/关停）、iTunes CN（曲库空）——
 * 优酷 web 搜索接口是唯一免登录、免签名、结构化 JSON 的国内源。
 *
 * API：GET https://search.youku.com/api/search?keyword=<词>
 *   匿名可用（需桌面 UA），返回 pageComponentList[].commonData：
 *   titleDTO.displayName（标题）/ feature（"2025 · 电视剧 · 中国 · 76集全(完结)"）/
 *   posterDTO.vThumbUrl（海报）/ showId（16 hex）/ 别名括号。
 *
 * ID 映射（与 googlebooksMetaProvider 同款）：showId（字符串）→ FNV-1a 稳定正数哈希落
 * tmdbId（32 位，碰撞概率极低）；搜索时把完整 meta 写 tmdb_meta_cache 的 id:<hash> 键，
 * fetchDetail 读缓存重建（弹窗「搜索→选中→绑定」连续操作必命中；未命中提示重搜）。
 *
 * 类型映射：优酷无独立 anime/variety kind——feature 类型段含「电影」→ movie，其余（电视剧/
 * 综艺/动漫/纪录片/少儿）→ tv（kind 枚举无综艺位，剧集位展示可接受）。
 */
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem } from './types'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import { BusinessError } from '@behind/utils'
import { metaCacheService, metaCacheKeys } from '@/service/Share/MetaCacheService'

const SEARCH_URL = 'https://search.youku.com/api/search'
const REQUEST_TIMEOUT_MS = 12000
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

/** showId → 稳定正数哈希（FNV-1a 32 位；与 googlebooksMetaProvider.hashVolumeId 同算法） */
export function hashYoukuShowId(showId: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < showId.length; i += 1) {
    h ^= showId.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** 优酷搜索条目（commonData 有用字段的窄投影） */
interface YoukuSearchItem {
  showId: string
  title: string
  /** 别名（标题括号「别名:xxx」内内容，无则 null） */
  alias: string | null
  /** feature 拆段：[年份, 类型, 地区, 集数]（如 "2025 · 电视剧 · 中国 · 76集全(完结)"） */
  featureParts: string[]
  posterUrl: string | null
}

function parseCommonData(cd: Record<string, unknown>): YoukuSearchItem | null {
  const showId = String(cd.showId ?? '').trim()
  const title = String((cd.titleDTO as any)?.displayName ?? '').trim()
  if (!showId || !title) return null
  // 标题「乘风2025(别名:乘风破浪的姐姐 第六季)」→ title + alias（全/半角括号与冒号均兼容）
  let mainTitle = title
  let alias: string | null = null
  const aliasMatch = title.match(/^(.+?)\s*[（(]\s*别名\s*[:：]\s*([^）)]+?)\s*[）)]\s*$/)
  if (aliasMatch && aliasMatch[2]) {
    mainTitle = aliasMatch[1].trim() || title
    alias = aliasMatch[2].trim()
  }
  const featureParts = String(cd.feature ?? '')
    .split('·')
    .map(s => s.trim())
    .filter(Boolean)
  const posterUrl = String((cd.posterDTO as any)?.vThumbUrl ?? '').trim() || null
  return { showId, title: mainTitle, alias, featureParts, posterUrl }
}

/** 优酷类型段 → mediaType：含「电影」→ movie，其余（电视剧/综艺/动漫/纪录片）→ tv */
function toMediaType(featureParts: string[]): 'movie' | 'tv' {
  return featureParts.some(p => p.includes('电影')) ? 'movie' : 'tv'
}

function toSearchItem(it: YoukuSearchItem): MetaSearchResultItem {
  const year = Number(it.featureParts[0]?.slice(0, 4)) >= 1900 ? Number(it.featureParts[0].slice(0, 4)) : null
  return {
    externalId: hashYoukuShowId(it.showId),
    source: 'youku',
    mediaType: toMediaType(it.featureParts),
    title: it.title,
    originalTitle: it.alias,
    releaseDate: null,
    year,
    posterPath: it.posterUrl,
    overview: it.featureParts.join(' · '),
    voteAverage: null,
    genres: []
  }
}

function toMetaColumn(it: YoukuSearchItem): TmdbMetaColumn {
  const searchItem = toSearchItem(it)
  return {
    tmdbId: searchItem.externalId,
    source: 'youku',
    mediaType: searchItem.mediaType,
    title: searchItem.title,
    originalTitle: searchItem.originalTitle,
    releaseDate: null,
    year: searchItem.year,
    posterPath: searchItem.posterPath,
    backdropPath: null,
    overview: searchItem.overview,
    voteAverage: null,
    genres: [],
    retrievedAt: new Date().toISOString()
  }
}

async function searchYouku(keyword: string): Promise<YoukuSearchItem[]> {
  const qs = new URLSearchParams({ keyword })
  const res = await fetch(`${SEARCH_URL}?${qs.toString()}`, {
    headers: { 'User-Agent': UA, Referer: 'https://search.youku.com/' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { pageComponentList?: Array<{ commonData?: Record<string, unknown> }> }
  return (data.pageComponentList ?? [])
    .map(c => c.commonData)
    .filter((cd): cd is Record<string, unknown> => !!cd)
    .map(parseCommonData)
    .filter((it): it is YoukuSearchItem => !!it)
}

export const youkuMetaProvider: MetaProvider = {
  source: 'youku',

  async search(query: string, _type, _page: number): Promise<MetaSearchResult> {
    let items: YoukuSearchItem[]
    try {
      items = await searchYouku(query)
    } catch {
      // 单来源失败交给 searchAll 的 per-source 降级（ok:false + error 透出）
      throw new Error('优酷搜索请求失败')
    }
    const results = items.map(toSearchItem)
    // 完整 meta 写 id:<hash> 缓存键供 fetchDetail 反查（必须 await，见文件头 googlebooks 同款注释）
    await Promise.all(
      items.map(it =>
        metaCacheService.put('youku', metaCacheKeys.id(hashYoukuShowId(it.showId)), toMediaType(it.featureParts), {
          ...toMetaColumn(it),
          showId: it.showId
        } as any)
      )
    )
    return { results, totalResults: results.length, totalPages: 1 }
  },

  async fetchDetail(externalId: number): Promise<TmdbMetaColumn> {
    const hit = await metaCacheService.get('youku', metaCacheKeys.id(externalId))
    if (!hit) {
      throw new BusinessError('优酷信息缓存已过期，请重新搜索该剧集后再绑定', 400)
    }
    const { showId: _showId, ...meta } = hit as any
    return meta as TmdbMetaColumn
  }
}
