import type { PanCrawlSearchProvider, SearchPage, SearchResult } from './types'

export interface BingProviderOptions {
  /** 语言（默认 zh-CN） */
  language?: string
  /** 每页最大结果数 */
  maxResults?: number
  /** 单次请求超时（毫秒） */
  timeoutMs?: number
  /** 测试用 fetch 替身 */
  fetchImpl?: typeof fetch
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/**
 * Bing HTML 端点搜索 Provider
 *
 * - 无需 apiKey（公开 HTML 端点，国内可直连）
 * - 走 GET https://www.bing.com/search?q=<query>&first=<offset>
 * - 支持翻页（first 参数偏移）
 * - 限频宽松（正常 User-Agent 即可，远高于 DDG）
 * - 2026-08-28 新增：替代 DuckDuckGo（国内被墙）的免费搜索方案
 */
export class BingProvider implements PanCrawlSearchProvider {
  private readonly options: Required<Pick<BingProviderOptions, 'language' | 'maxResults' | 'timeoutMs'>> & BingProviderOptions

  constructor(options: BingProviderOptions = {}) {
    this.options = {
      language: options.language || 'zh-CN',
      maxResults: Math.min(50, Math.max(1, options.maxResults !== undefined ? Number(options.maxResults) : 10)),
      timeoutMs: options.timeoutMs || 15000,
      fetchImpl: options.fetchImpl
    }
  }

  async search(query: string, page: number): Promise<SearchPage> {
    // Bing 翻页：first 参数（1-based offset，每页10条）
    const first = (Math.max(1, page) - 1) * 10 + 1
    const params = new URLSearchParams({
      q: query,
      first: String(first),
      count: String(Math.min(10, this.options.maxResults)),
      setmkt: this.options.language,
      setlang: 'zh-Hans'
    })

    const url = `https://www.bing.com/search?${params}`
    const fetchFn = this.options.fetchImpl || fetch
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs)

    try {
      const response = await fetchFn(url, {
        method: 'GET',
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml',
          'Accept-Language': `${this.options.language},en;q=0.8`
        },
        signal: controller.signal
      })

      if (!response.ok) {
        throw new Error(`Bing 请求失败: HTTP ${response.status}`)
      }

      const html = await response.text()
      const results = this.parseHtml(html).slice(0, this.options.maxResults)

      return {
        results,
        searchUrl: `Bing: ${query}`,
        page
      }
    } finally {
      clearTimeout(timer)
    }
  }

  /** 从 Bing HTML 中提取搜索结果 */
  private parseHtml(html: string): SearchResult[] {
    const results: SearchResult[] = []

    // Bing 结果在 <li class="b_algo"> 内，标题是 <h2><a href="URL">TITLE</a></h2>
    const itemRegex = /<li\s+class="b_algo"[^>]*>([\s\S]*?)<\/li>/g
    let itemMatch: RegExpExecArray | null

    while ((itemMatch = itemRegex.exec(html)) !== null) {
      const block = itemMatch[1]

      // 提取标题和链接
      const titleMatch = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/)
      if (!titleMatch) continue

      const url = titleMatch[1]
      const title = titleMatch[2].replace(/<[^>]+>/g, '').trim()

      // 提取摘要：<p class="b_lineclamp2/3"> 或 <div class="b_caption"><p>
      let snippet = ''
      const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/)
      if (snippetMatch) {
        snippet = snippetMatch[1].replace(/<[^>]+>/g, '').trim()
      }

      if (title && url && url.startsWith('http')) {
        results.push({ title, url, snippet })
      }
    }

    return results
  }
}
