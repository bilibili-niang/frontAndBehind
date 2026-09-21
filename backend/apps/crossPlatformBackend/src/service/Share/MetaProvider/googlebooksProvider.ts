/**
 * googlebooksProvider - Google Books 书籍元数据（AI 资源类型清洗 M3，.docs/09-20 §5）
 *
 * 定位：**离线富化专用**——供 enrich.ts 对 book/comic kind 的 works 项按题名搜索补全
 * 书籍元数据（封面/作者/年份/简介）。**不进 MetaProvider.providers 注册表**：
 * Google Books volumeId 是字符串，与手动匹配链路的 externalId:number / share_film.tmdbId:BIGINT
 * 体系冲突；富化路径 volumeId 落 film.extraMeta，tmdbId 保持伪 ID。
 *
 * ⚠️ 网络现状（2026-09-20 实测）：www.googleapis.com 国内直连被墙（000）。与 Bangumi/RAWG 同款解法：
 * Cloudflare Workers 反代后 cron_config `googlebooks_config` 写 { host } 即切通，无需改代码。
 * **进程级熔断**：网络失败（超时/拒连）后 10 分钟内直接跳过调用——防被墙时爬取管线的
 * book 项逐个等满超时（enrichWorks 串行，20 项 book 合集会阻塞 5 分钟）。
 *
 * API：GET /books/v1/volumes?q=<题名>&maxResults=3&printType=books（免费无 key，限流 1000/IP/day）
 */
import CronConfigRepository from '@/repository/CronConfigRepository'
import { buildSignedHeaders } from './proxySigner'

const OFFICIAL_HOST = 'https://www.googleapis.com'
const CONFIG_KEY = 'googlebooks_config'
const CONFIG_CACHE_MS = 5 * 60 * 1000
const REQUEST_TIMEOUT_MS = 15000
/** 熔断窗口：网络失败后跳过时长（反代配置好后自动恢复） */
const BREAKER_COOLDOWN_MS = 10 * 60 * 1000

const configRepo = new CronConfigRepository()
let hostCache: { value: string; at: number } | null = null
/** googlebooks_config.apiKey 缓存（无 key 时官方匿名配额常被共享出口打爆，2026-09-20 实测稳定 429） */
let apiKeyCache: { value: string | null; at: number } | null = null
/** 熔断态：null=未熔断；时间戳=熔断至该时刻 */
let breakerUntil: number | null = null

async function resolveHost(): Promise<string> {
  if (hostCache && Date.now() - hostCache.at < CONFIG_CACHE_MS) return hostCache.value
  try {
    const cfg = await configRepo.getJson<{ host?: string; apiKey?: string }>(CONFIG_KEY, {})
    apiKeyCache = { value: cfg.apiKey ?? null, at: Date.now() }
    if (cfg.host) {
      hostCache = { value: cfg.host.replace(/\/+$/, ''), at: Date.now() }
      return hostCache.value
    }
  } catch {
    // 配置读失败按官方域名兜底
  }
  if (!apiKeyCache) apiKeyCache = { value: null, at: Date.now() }
  hostCache = { value: OFFICIAL_HOST, at: Date.now() }
  return OFFICIAL_HOST
}

/** config.apiKey 缓存读取（resolveHost 刷新时同步更新）；未配置返回 null */
async function resolveApiKey(): Promise<string | null> {
  if (apiKeyCache && Date.now() - apiKeyCache.at < CONFIG_CACHE_MS) return apiKeyCache.value
  await resolveHost()
  return apiKeyCache?.value ?? null
}

/** 富化结果（与 enrich.ts ruleWorkItem 字段对齐；未命中返回 null） */
export interface GoogleBookMeta {
  /** 书名（Google Books 规范名，可能比 works 清洗名更标准） */
  title: string
  /** 副题/原题（有则并入 originalTitle） */
  subtitle: string | null
  authors: string[]
  publisher: string | null
  /** YYYY 或 YYYY-MM-DD */
  publishedDate: string | null
  year: number | null
  /** 缩略图完整 URL（http 前缀，前端 tmdbImageUrl 原样直连） */
  posterPath: string | null
  overview: string | null
  categories: string[]
  /** Google Books 卷 id（字符串，落 extraMeta.volumeId，为未来手动跳转预留） */
  volumeId: string
}

interface VolumeInfo {
  title?: string
  subtitle?: string
  authors?: string[]
  publisher?: string
  publishedDate?: string
  description?: string
  categories?: string[]
  imageLinks?: { thumbnail?: string; smallThumbnail?: string }
}

/** 按题名搜索书籍，取首个可读条目；网络/解析失败返回 null（不抛——富化是尽力而为） */
export async function searchBookMeta(queryTitle: string): Promise<GoogleBookMeta | null> {
  if (breakerUntil && Date.now() < breakerUntil) return null
  const host = await resolveHost()
  const qs = new URLSearchParams({ q: queryTitle, maxResults: '3', printType: 'books' })
  // 官方匿名配额按出口 IP 共享（Workers 出口段常年 429），配置了 key 则强制走 key 配额
  const apiKey = await resolveApiKey()
  if (apiKey) qs.set('key', apiKey)
  try {
    const signedHeaders = await buildSignedHeaders('GET', host, '/books/v1/volumes', qs)
    // Referer 固定为反代域：key 加 HTTP referrers 限制（GoogleBooksKeyAPI限制操作清单 §5.3）后，
    // Google 校验该头；Node fetch 默认不带 Referer，缺了会被 403 API_KEY_HTTP_REFERRER_BLOCKED 全拦截
    const res = await fetch(`${host}/books/v1/volumes?${qs.toString()}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { ...signedHeaders, Referer: 'https://gbooks.fight4beauty.com/' }
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { items?: Array<{ id: string; volumeInfo?: VolumeInfo }> }
    const hit = (data.items ?? []).find((it) => it.volumeInfo?.title)
    if (!hit) return null
    const v = hit.volumeInfo ?? {}
    const year = v.publishedDate ? Number(String(v.publishedDate).slice(0, 4)) || null : null
    return {
      title: v.title ?? queryTitle,
      subtitle: v.subtitle ?? null,
      authors: v.authors ?? [],
      publisher: v.publisher ?? null,
      publishedDate: v.publishedDate ?? null,
      year,
      posterPath: v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? null,
      overview: v.description ?? null,
      categories: v.categories ?? [],
      volumeId: hit.id
    }
  } catch {
    // 网络失败触发熔断（10 分钟内跳过），返回 null 保持规则判定态
    breakerUntil = Date.now() + BREAKER_COOLDOWN_MS
    return null
  }
}
