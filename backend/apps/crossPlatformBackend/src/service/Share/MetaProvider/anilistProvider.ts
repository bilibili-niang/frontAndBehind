/**
 * anilistProvider - AniList 动漫元数据 Provider（2026-09-09 多来源改造新增）
 *
 * 动漫条目补源（TMDB 对 ACG 收录偏弱），与 bangumiProvider 的定位差异：
 * - AniList 国内可直连（2026-09-09 实测 graphql.anilist.co 200），当下即可用；
 *   bangumi 数据更中文化但全域被 GFW 封锁，需反代后才可用（见 bangumiProvider 头注释）
 * - 免费无 key，GraphQL；非浏览器 UA 会被拒（返回 temporarily disabled），必须带浏览器式请求头
 * - 简介为英文/罗马字（无中文），评分为 100 分制（落库换算 10 分制）
 * - 海报/横幅 s4.anilist.co 国内可直连，存完整 URL（前端 tmdbImageUrl 对 http 开头原样透传）
 */
import { detailOnlyLogger } from '@/config/log4j'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem } from './types'

const HOST = 'https://graphql.anilist.co'
const REQUEST_TIMEOUT_MS = 15000
const SEARCH_PAGE_SIZE = 20
/** 「剧集」档对应的 AniList format 集合；「电影」= [MOVIE] */
const TV_FORMATS = ['TV', 'TV_SHORT', 'OVA', 'ONA', 'SPECIAL']
const MOVIE_FORMATS = ['MOVIE']

/** AniList 强制浏览器式请求头：无 UA 直接拒绝（temporarily disabled 假象） */
const REQUEST_HEADERS: Record<string, string> = {
  'content-type': 'application/json',
  accept: 'application/json',
  'user-agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  origin: 'https://anilist.co',
  referer: 'https://anilist.co/'
}

const MEDIA_FIELDS = `
  id
  format
  seasonYear
  title { romaji english native }
  coverImage { large }
  bannerImage
  averageScore
  genres
  startDate { year month day }
`

interface AnilistMedia {
  id: number
  format: string
  seasonYear: number | null
  title: { romaji: string | null; english: string | null; native: string | null }
  coverImage: { large: string | null } | null
  bannerImage: string | null
  averageScore: number | null
  genres: string[] | null
  startDate: { year: number | null; month: number | null; day: number | null }
  description?: string | null
}

async function graphql(query: string, variables: Record<string, unknown>): Promise<any> {
  const res = await fetch(HOST, {
    method: 'POST',
    headers: REQUEST_HEADERS,
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`AniList ${res.status}: ${text.slice(0, 200)}`)
  const json = JSON.parse(text)
  if (json.errors?.length) throw new Error(`AniList GraphQL: ${JSON.stringify(json.errors[0]).slice(0, 200)}`)
  return json.data
}

/** format 归一：MOVIE → movie，其余（TV/TV_SHORT/OVA/ONA/SPECIAL）→ tv */
function detectMediaType(media: AnilistMedia): 'movie' | 'tv' {
  return media.format === 'MOVIE' ? 'movie' : 'tv'
}

function toReleaseDate(media: AnilistMedia): string | null {
  const d = media.startDate
  if (!d?.year) return null
  const mm = d.month ? String(d.month).padStart(2, '0') : null
  const dd = d.day ? String(d.day).padStart(2, '0') : null
  return [String(d.year), mm, dd].filter(Boolean).join('-')
}

/** 简介剥 HTML 标签（AniList description 含 <br>/<i> 等） */
function stripHtml(raw: string | null | undefined): string {
  return (raw || '').replace(/<[^>]+>/g, '').trim()
}

function toMeta(media: AnilistMedia, fallbackTitle = ''): TmdbMetaColumn {
  const releaseDate = toReleaseDate(media)
  return {
    tmdbId: media.id,
    source: 'anilist',
    mediaType: detectMediaType(media),
    title: media.title.english || media.title.romaji || fallbackTitle,
    originalTitle: media.title.native,
    releaseDate,
    year: media.seasonYear ?? (releaseDate ? Number(releaseDate.slice(0, 4)) : null),
    posterPath: media.coverImage?.large ?? null,
    backdropPath: media.bannerImage ?? null,
    overview: stripHtml(media.description),
    voteAverage: media.averageScore != null ? Math.round(media.averageScore) / 10 : null,
    genres: (media.genres || []).slice(0, 5),
    retrievedAt: new Date().toISOString()
  }
}

function toSearchItem(media: AnilistMedia): MetaSearchResultItem {
  const releaseDate = toReleaseDate(media)
  return {
    externalId: media.id,
    source: 'anilist',
    mediaType: detectMediaType(media),
    title: media.title.english || media.title.romaji || '',
    originalTitle: media.title.native,
    releaseDate,
    year: media.seasonYear ?? (releaseDate ? Number(releaseDate.slice(0, 4)) : null),
    posterPath: media.coverImage?.large ?? null,
    overview: stripHtml(media.description),
    voteAverage: media.averageScore != null ? Math.round(media.averageScore) / 10 : null,
    genres: (media.genres || []).slice(0, 5)
  }
}

const SEARCH_QUERY = `
  query ($search: String, $formats: [MediaFormat], $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { total }
      media(search: $search, type: ANIME, sort: SEARCH_MATCH, format_in: $formats, isAdult: false) {
        ${MEDIA_FIELDS}
      }
    }
  }
`

const DETAIL_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      ${MEDIA_FIELDS}
      description(asHtml: false)
    }
  }
`

export const anilistProvider: MetaProvider = {
  source: 'anilist',

  async search(query, type, page): Promise<MetaSearchResult> {
    const data = await graphql(SEARCH_QUERY, {
      search: query,
      // multi=不过滤 format（MOVIE + TV 系列全量）；movie/tv 精确过滤
      formats: type === 'movie' ? MOVIE_FORMATS : type === 'tv' ? TV_FORMATS : undefined,
      page: Math.max(1, page),
      perPage: SEARCH_PAGE_SIZE
    })
    const page_ = data?.Page
    const mediaList: AnilistMedia[] = page_?.media || []
    const total: number = page_?.pageInfo?.total || 0
    detailOnlyLogger.debug(`[anilistProvider] 搜索 "${query}" page=${page} → ${mediaList.length}/${total}`)
    return {
      results: mediaList.map(toSearchItem),
      totalResults: total,
      totalPages: Math.ceil(total / SEARCH_PAGE_SIZE)
    }
  },

  async fetchDetail(externalId, _type): Promise<TmdbMetaColumn> {
    const data = await graphql(DETAIL_QUERY, { id: externalId })
    if (!data?.Media) throw new Error(`AniList 条目不存在: id=${externalId}`)
    return toMeta(data.Media)
  }
}
