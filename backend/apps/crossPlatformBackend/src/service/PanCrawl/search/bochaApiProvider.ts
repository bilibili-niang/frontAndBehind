import type { PanCrawlSearchProvider, SearchPage, SearchResult } from './types'

export interface BochaApiProviderOptions {
  apiKey?: string
  searchType?: 'web' | 'ai'
  freshness?: 'noLimit' | 'oneDay' | 'oneWeek' | 'oneMonth' | 'oneYear'
  count?: number
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export class BochaApiProvider implements PanCrawlSearchProvider {
  private readonly options: Required<Pick<BochaApiProviderOptions, 'apiKey' | 'searchType' | 'freshness' | 'count' | 'timeoutMs'>> & BochaApiProviderOptions

  constructor(options: BochaApiProviderOptions = {}) {
    this.options = {
      apiKey: options.apiKey || process.env.BOCHA_API_KEY || '',
      searchType: options.searchType || 'web',
      // 默认 oneWeek：只搜新发布资源页，提高命中率 + 省配额。2026-08-28 step2
      freshness: options.freshness || 'oneWeek',
      count: Math.min(50, Math.max(1, Number(options.count || 10))),
      fetchImpl: options.fetchImpl || fetch,
      timeoutMs: options.timeoutMs || 15000
    }
  }

  async search(query: string, page: number): Promise<SearchPage> {
    if (!this.options.apiKey) {
      throw new Error('BOCHA_API_KEY 未配置')
    }

    const url = 'https://api.bochaai.com/v1/web-search'
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs)

    try {
      const response = await this.options.fetchImpl(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query,
          freshness: this.options.freshness,
          count: this.options.count,
          page
        }),
        signal: controller.signal
      })

      if (!response.ok) {
        throw new Error(`博查API 请求失败: HTTP ${response.status}`)
      }

      const payload = await response.json() as any
      
      if (payload?.code !== 200) {
        throw new Error(payload?.msg || '博查API 返回错误')
      }

      // 解析博查API响应格式
      const results: SearchResult[] = (payload?.data?.webPages?.value || [])
        .map((item: any) => ({
          title: String(item?.name || ''),
          url: String(item?.url || ''),
          snippet: String(item?.snippet || '')
        }))
        .filter((item: SearchResult) => item.title && item.url)

      return {
        results,
        searchUrl: `博查${this.options.searchType === 'ai' ? 'AI' : 'Web'}搜索: ${query}`,
        page
      }
    } finally {
      clearTimeout(timer)
    }
  }
}