import type { PanCrawlSearchProvider, SearchPage, SearchResult } from './types'

export interface UapiProviderOptions {
  apiKey: string
  baseUrl?: string
  limit?: number
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

interface UapiResult {
  title: string
  url: string
  snippet: string
  domain: string
  source: string
  position: number
  score: number
}

interface UapiResponse {
  code: string
  message: string
  data: {
    results: UapiResult[]
    sources: Array<{ name: string; status: string; result_count: number }>
    process_time_ms: number
  }
}

/**
 * Uapis 搜索聚合 Provider
 *
 * - POST https://uapis.cn/api/v1/search/aggregate
 * - 需要 apiKey（密钥）
 * - 聚合多搜索引擎，返回结果丰富
 * - 支持分页（page 参数）
 */
export class UapiProvider implements PanCrawlSearchProvider {
  private readonly apiKey: string
  private readonly baseUrl: string
  private readonly limit: number
  private readonly timeoutMs: number
  private readonly fetchImpl?: typeof fetch

  constructor(options: UapiProviderOptions) {
    if (!options.apiKey) throw new Error('UapiProvider: apiKey 不能为空')
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl || 'https://uapis.cn/api/v1/search/aggregate'
    this.limit = Math.min(50, Math.max(1, options.limit || 10))
    this.timeoutMs = options.timeoutMs || 20000
    this.fetchImpl = options.fetchImpl
  }

  async search(query: string, page: number): Promise<SearchPage> {
    const fetchFn = this.fetchImpl || fetch
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const response = await fetchFn(this.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query,
          key: this.apiKey,
          limit: this.limit,
          page: Math.max(1, page)
        }),
        signal: controller.signal
      })

      if (!response.ok) {
        throw new Error(`Uapi 请求失败: HTTP ${response.status}`)
      }

      const json = (await response.json()) as UapiResponse

      if (json.code && json.code !== 'SUCCESS') {
        throw new Error(`Uapi 错误: ${json.code} - ${json.message}`)
      }

      const results: SearchResult[] = (json.data?.results || []).map(item => ({
        title: item.title || '',
        url: item.url || '',
        snippet: item.snippet || ''
      }))

      return {
        results,
        searchUrl: `Uapi: ${query}`,
        page
      }
    } finally {
      clearTimeout(timer)
    }
  }
}
