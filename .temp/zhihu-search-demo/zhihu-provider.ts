/**
 * 知乎站内搜索 Provider —— 适配器原型（demo 版，2026-09-08）
 *
 * 契约对齐 crossPlatformBackend 的 PanCrawlSearchProvider：
 *   search(query, page, suffix?) => Promise<SearchPage>
 * 本文件自包含（不 import src/），验证通过后拷入
 *   src/service/PanCrawl/search/zhihuProvider.ts
 * 并在 providerRegistry.ts 注册 type 'zhihu'（三步：类型联合 + switch case + 重启）。
 *
 * 数据源：GET https://www.zhihu.com/api/v4/search_v3
 *   - 必须带 d_c0 cookie（游客可从首页 Set-Cookie 免登录获取；登录 z_c0 更稳）
 *   - x-zse-96 签名是否必需，以 probe-zhihu.mts 实测为准（401/403 = 必需）
 *   - config.cookie 支持直接粘贴浏览器整串 cookie 覆盖自动获取的游客 cookie
 */

// ---- 内联契约（拷入 src/ 时改回 `from './types'`）----
export interface SearchResult {
  title: string
  url: string
  snippet: string
  pageHtml?: string
}
export interface SearchPage {
  results: SearchResult[]
  searchUrl: string
  page: number
}
export interface PanCrawlSearchProvider {
  search(query: string, page: number, suffix?: string): Promise<SearchPage>
}

// ---- 内联工具（拷入 src/ 时改回 `from '@/utils/httpFetch'`）----
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

export class RateLimitError extends Error {
  readonly provider: string
  constructor(provider: string, detail = '') {
    super(detail ? `${provider} 接口限流(429)：${detail}` : `${provider} 接口限流(429)`)
    this.name = 'RateLimitError'
    this.provider = provider
  }
}

async function requestWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

// ---- Provider 本体 ----

export interface ZhihuProviderOptions {
  /** 登录态或游客 cookie 串（含 d_c0；登录态 z_c0 可提升配额与可见内容） */
  cookie?: string
  /** 每页最大结果数（1~20，search_v3 单页上限 20） */
  maxResults?: number
  /** 单次请求超时（毫秒） */
  timeoutMs?: number
  /** 垂直过滤：article | answer | zvideo | 空=全部 */
  vertical?: string
  /** 排序：created_time | upvoted_count | 空=综合 */
  sort?: string
  /** 时间过滤：a_week | a_month | a_year | 空=不限 */
  timeInterval?: string
  /** 测试用 fetch 替身 */
  fetchImpl?: typeof fetch
}

/** search_v3 data[] 元素（仅声明用到的字段） */
interface SearchV3Item {
  type?: string
  object?: {
    type?: string
    title?: string
    excerpt?: string
    description?: string
    url?: string
    question?: { title?: string }
  }
}

export class ZhihuProvider implements PanCrawlSearchProvider {
  private readonly options: Required<Pick<ZhihuProviderOptions, 'maxResults' | 'timeoutMs'>> &
    ZhihuProviderOptions
  /** 自动获取的游客 cookie（首次请求时缓存） */
  private guestCookie = ''

  constructor(options: ZhihuProviderOptions = {}) {
    this.options = {
      maxResults: Math.min(20, Math.max(1, options.maxResults ?? 10)),
      timeoutMs: options.timeoutMs ?? 15000,
      vertical: options.vertical,
      sort: options.sort,
      timeInterval: options.timeInterval,
      cookie: options.cookie,
      fetchImpl: options.fetchImpl
    }
  }

  async search(query: string, page: number, suffix?: string): Promise<SearchPage> {
    // 站内搜索用纯关键词：suffix（如"网盘"提示词）拼上反而污染知乎召回，与 Bing/uapi 剥 suffix 同理
    const keyword = suffix ? query.replace(suffix, '').trim() : query
    const offset = (page - 1) * 20
    const url =
      `https://www.zhihu.com/api/v4/search_v3?t=general&q=${encodeURIComponent(keyword)}` +
      `&correction=1&offset=${offset}&limit=${this.options.maxResults}` +
      `&search_source=Normal&vertical=${this.options.vertical ?? ''}&sort=${this.options.sort ?? ''}` +
      `&time_interval=${this.options.timeInterval ?? ''}`

    const response = await requestWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          'User-Agent': DESKTOP_UA,
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          Referer: `https://www.zhihu.com/search?q=${encodeURIComponent(keyword)}&type=content`,
          Cookie: await this.resolveCookie()
        }
      },
      this.options.timeoutMs,
      this.options.fetchImpl || fetch
    )

    if (response.status === 429) {
      throw new RateLimitError('知乎')
    }
    if (!response.ok) {
      // 401/403 大概率是缺 x-zse-96 签名或 cookie 失效
      throw new Error(
        `知乎搜索请求失败: HTTP ${response.status}` +
          (response.status === 401 || response.status === 403
            ? '（疑似需要 x-zse-96 签名或更新 cookie）'
            : '')
      )
    }

    const payload = (await response.json()) as { data?: SearchV3Item[]; error?: unknown }
    if (payload.error) {
      throw new Error(`知乎搜索返回错误: ${JSON.stringify(payload.error).slice(0, 200)}`)
    }

    const results = this.parseItems(payload.data ?? []).slice(0, this.options.maxResults)
    return { results, searchUrl: `知乎: ${keyword}`, page }
  }

  /** cookie 解析：显式配置 > 缓存的游客 cookie > 现取 */
  private async resolveCookie(): Promise<string> {
    if (this.options.cookie) return this.options.cookie
    if (!this.guestCookie) {
      this.guestCookie = await this.fetchGuestCookie()
    }
    return this.guestCookie
  }

  /** 从知乎首页 Set-Cookie 提取游客标识（d_c0 等），失败返回空串（由 API 端拒答暴露问题） */
  private async fetchGuestCookie(): Promise<string> {
    try {
      const res = await requestWithTimeout(
        'https://www.zhihu.com/',
        {
          method: 'GET',
          headers: { 'User-Agent': DESKTOP_UA, Accept: 'text/html', 'Accept-Language': 'zh-CN,zh;q=0.9' }
        },
        this.options.timeoutMs,
        this.options.fetchImpl || fetch
      )
      await res.text()
      const raw: string[] =
        typeof (res.headers as any).getSetCookie === 'function'
          ? (res.headers as any).getSetCookie()
          : []
      const parts = raw.map((l) => l.split(';')[0]).filter((kv) => kv.includes('='))
      return parts.join('; ')
    } catch {
      return ''
    }
  }

  /** search_v3 data[] → SearchResult[]：兼容 article / answer / zvideo 三种 object */
  private parseItems(items: SearchV3Item[]): SearchResult[] {
    const results: SearchResult[] = []
    for (const item of items) {
      if (item.type !== 'search_result' || !item.object) continue
      const obj = item.object
      const title = obj.title || obj.question?.title || ''
      const snippet = (obj.excerpt || obj.description || '').replace(/<[^>]+>/g, '').trim()
      const url = obj.url || ''
      if (title && url) {
        results.push({ title: title.slice(0, 200), url, snippet: snippet.slice(0, 300) })
      }
    }
    return results
  }
}
