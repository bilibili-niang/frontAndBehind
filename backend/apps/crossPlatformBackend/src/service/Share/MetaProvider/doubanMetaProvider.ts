/**
 * doubanMetaProvider - 豆瓣书籍手动匹配 Provider（2026-10-09）
 *
 * 背景：Google Books 对中文书覆盖缺口大（库内 book 条目大量 notFound）。豆瓣书籍
 * suggest 接口实测匿名可用（免登录免签名）——此前影视矩阵（.temp/douban-poc）否决的是
 * Frodo/m 站/web search 端点，book.douban.com/j/subject_suggest 是漏测活口。
 * 中文覆盖实测（2026-10-09）：三体（多版本）/诡秘之主（含分卷）/活着/海贼王漫画全命中，
 * 正是 Google Books 的盲区。
 *
 * API：GET https://book.douban.com/j/subject_suggest?q=<词>
 *   返回 [{ title, url, pic, author_name, year, type:'b', id }]——suggest 无评分/简介
 *   （详情页 HTML 含评分/ISBN/简介，但爬 HTML 反爬更凶，暂不取，overview 用作者兜信息面）。
 *
 * ID 映射（googlebooks/youku 同款）：subject id → fnv1a32 哈希落 tmdbId；搜索时完整 meta
 * 写 tmdb_meta_cache 的 id:<hash> 键，fetchDetail 读缓存反查（弹窗「搜索→选中→绑定」
 * 连续操作必命中；未命中提示重搜）。
 *
 * 海报：doubanio 图床强制 *.douban.com Referer（2026-10-09 实测无 referer 418 / 外站 403），
 * 浏览器直挂必裂图——出口统一改写为后端代理路径 /api/share/douban-image/...（ShareController
 * 豆瓣封面代理，带豆瓣 Referer 转发，模式同 /share/tmdb-image），尺寸 s→l 提质。
 *
 * ⚠️ 非官方接口：进程级熔断（请求失败后 10 分钟跳过）——防反爬升级时拖垮 searchAll
 * 并行（googlebooksProvider 同款语义）；条目自动匹配 cron 对豆瓣的调用量与手动搜索同量级
 * （searchAll 并行源之一），无独立限流，被封禁由熔断兜住并走其余来源。
 */
import type { MetaProvider, MetaSearchResult, MetaSearchResultItem } from './types'
import type { TmdbMetaColumn } from '@/schema/share/Share'
import { BusinessError } from '@behind/utils'
import pLimit from 'p-limit'
import { fnv1a32 } from './fnv1a'
import { metaCacheService, metaCacheKeys } from '@/service/Share/MetaCacheService'
import { DESKTOP_UA } from '@/utils/httpFetch'
import { httpJson } from '@/utils/httpClient'

const SUGGEST_URL = 'https://book.douban.com/j/subject_suggest'
const REQUEST_TIMEOUT_MS = 10000
const UA = DESKTOP_UA
/** 熔断窗口：请求失败后跳过时长（反爬风控通常分钟级解封，到点自动恢复探测） */
const BREAKER_COOLDOWN_MS = 10 * 60 * 1000

/** 熔断态：null=未熔断；时间戳=熔断至该时刻 */
let breakerUntil: number | null = null

/** 豆瓣 suggest 条目（接口原始字段的窄投影） */
export interface DoubanSuggestEntry {
  /** 豆瓣 subject id（数字字符串） */
  id: string
  title: string
  /** 作者（接口为单字符串，含「[日] 」国籍前缀等） */
  authorName: string | null
  /** 出版年份（四位字符串） */
  year: string | null
  /** 封面 URL（doubanio 图床完整地址） */
  pic: string | null
}

/** 豆瓣书籍归一化 meta（搜索结果与富化共用；enrich.ts 按 source 字段区分来源） */
export interface DoubanBookMeta {
  source: 'douban'
  title: string
  authors: string[]
  year: number | null
  /** 后端封面代理路径（/api/share/douban-image/...）或 null */
  posterPath: string | null
  overview: string
  /** 豆瓣 subject id 数字（落 extraMeta 供溯源） */
  doubanSubjectId: number
}

/**
 * suggest 原始条目 → 归一化（纯函数，单测覆盖）
 * type !== 'b'（书籍）的条目丢弃；缺 id/title 丢弃
 */
export function parseSuggestEntry(raw: Record<string, unknown>): DoubanSuggestEntry | null {
  if (String(raw.type ?? '') !== 'b') return null
  const id = String(raw.id ?? '').trim()
  const title = String(raw.title ?? '').trim()
  if (!id || !title) return null
  const authorName = String(raw.author_name ?? '').trim() || null
  const yearRaw = String(raw.year ?? '').trim()
  const year = /^\d{4}$/.test(yearRaw) ? yearRaw : null
  const pic = String(raw.pic ?? '').trim() || null
  return { id, title, authorName, year, pic }
}

/**
 * doubanio 封面 URL → 后端代理路径（纯函数，单测覆盖）
 *
 * 契约：suggest 的 pic 形如 https://img{N}.doubanio.com/view/subject/<size>/public/<file>.<ext>；
 * 命中则产出 /api/share/douban-image/view/subject/l/public/<file>.<ext>（尺寸提升为 l 大图，
 * 代理侧对无 l 变体的老条目自动回退 s）。不命中契约（图床改版等）返回 null——不透传
 * doubanio 原始 URL（浏览器直挂必 418 裂图）。
 */
export function doubanCoverProxyPath(picUrl: string | null | undefined): string | null {
  if (!picUrl) return null
  const m = picUrl.match(/^https?:\/\/img\d\.doubanio\.com\/(view\/subject\/([a-z]+)\/public\/[\w-]+\.(?:jpg|png|webp))$/i)
  if (!m) return null
  return `/api/share/douban-image/${m[1].replace(/\/subject\/[a-z]+\//i, '/subject/l/')}`
}

function toDoubanBookMeta(entry: DoubanSuggestEntry): DoubanBookMeta {
  return {
    source: 'douban',
    title: entry.title,
    authors: entry.authorName ? [entry.authorName] : [],
    year: entry.year ? Number(entry.year) : null,
    posterPath: doubanCoverProxyPath(entry.pic),
    overview: entry.authorName ?? '',
    doubanSubjectId: Number(entry.id)
  }
}

function toSearchItem(meta: DoubanBookMeta): MetaSearchResultItem {
  return {
    externalId: fnv1a32(String(meta.doubanSubjectId)),
    source: 'douban',
    mediaType: 'book',
    title: meta.title,
    originalTitle: meta.authors[0] ?? null,
    releaseDate: meta.year ? `${meta.year}` : null,
    year: meta.year,
    posterPath: meta.posterPath,
    overview: meta.overview,
    voteAverage: null,
    genres: []
  }
}

function toMetaColumn(meta: DoubanBookMeta): TmdbMetaColumn {
  const searchItem = toSearchItem(meta)
  return {
    tmdbId: searchItem.externalId,
    source: 'douban',
    mediaType: 'book',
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

async function searchSuggest(keyword: string): Promise<DoubanSuggestEntry[]> {
  const qs = new URLSearchParams({ q: keyword })
  // 传输层换 httpJson（步骤 4 弹性加固）；UA/Referer 透传，手写 breakerUntil 熔断保持不动
  const data = await httpJson<Array<Record<string, unknown>>>(`${SUGGEST_URL}?${qs.toString()}`, {
    headers: { 'User-Agent': UA, Referer: 'https://book.douban.com/' },
    timeoutMs: REQUEST_TIMEOUT_MS
  })
  return (Array.isArray(data) ? data : [])
    .map(parseSuggestEntry)
    .filter((it): it is DoubanSuggestEntry => !!it)
}

/** 按题名搜索豆瓣书籍，取首个命中；失败/未命中返回 null（富化是尽力而为，不抛） */
export async function searchDoubanBookMeta(queryTitle: string): Promise<DoubanBookMeta | null> {
  if (breakerUntil && Date.now() < breakerUntil) return null
  try {
    const entries = await searchSuggest(queryTitle)
    return entries[0] ? toDoubanBookMeta(entries[0]) : null
  } catch {
    breakerUntil = Date.now() + BREAKER_COOLDOWN_MS
    return null
  }
}

export const doubanMetaProvider: MetaProvider = {
  source: 'douban',

  async search(query: string, _type, _page: number): Promise<MetaSearchResult> {
    let entries: DoubanSuggestEntry[]
    try {
      entries = await searchSuggest(query)
    } catch (e) {
      breakerUntil = Date.now() + BREAKER_COOLDOWN_MS
      // 单来源失败交给 searchAll 的 per-source 降级（ok:false + error 透出）
      throw new Error(`豆瓣搜索请求失败（${(e as Error).message?.slice(0, 60)}）`)
    }
    const metas = entries.map(toDoubanBookMeta)
    const results = metas.map(toSearchItem)
    // 完整 meta 写 id:<hash> 缓存键供 fetchDetail 反查（必须 await：autoEnrichBySource /
    // manualBind 是「search → 立即 fetchDetail」连续调用，fire-and-forget 有竞态，见 googlebooks 同款注释）
    // 步骤 4 弹性加固：批量缓存写入套 pLimit(5)，防结果集大时并发写库挤占连接池
    const cacheLimit = pLimit(5)
    await Promise.all(
      metas.map(meta =>
        cacheLimit(() =>
          metaCacheService.put('douban', metaCacheKeys.id(fnv1a32(String(meta.doubanSubjectId))), 'book', {
            ...toMetaColumn(meta),
            doubanSubjectId: meta.doubanSubjectId
          } as any)
        )
      )
    )
    return { results, totalResults: results.length, totalPages: 1 }
  },

  async fetchDetail(externalId: number): Promise<TmdbMetaColumn> {
    const hit = await metaCacheService.get('douban', metaCacheKeys.id(externalId))
    if (!hit) {
      throw new BusinessError('豆瓣书籍信息缓存已过期，请重新搜索该书籍后再绑定', 400)
    }
    const { doubanSubjectId: _doubanSubjectId, ...meta } = hit as any
    return meta as TmdbMetaColumn
  }
}
