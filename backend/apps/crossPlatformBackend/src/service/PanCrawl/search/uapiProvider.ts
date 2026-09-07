import type { PanCrawlSearchProvider, SearchPage, SearchResult } from './types'
import { detailOnlyLogger } from '../../../config/log4j'
import { requestWithTimeout, RateLimitError } from '@/utils/httpFetch'

export interface UapiProviderOptions {
  apiKey: string
  /** 聚合搜索接口地址 */
  baseUrl?: string
  limit?: number
  timeoutMs?: number
  /** 站内搜索域名列表（资源站）：非空时搜索词追加 site:<domain> 逐站并发搜索，结果全部锁定为资源站页面 */
  siteFilters?: string[]
  fetchImpl?: typeof fetch
}

/** 聚合搜索返回的单条结果（uapis.cn 实际为顶层平铺结构） */
interface UapiResult {
  title: string
  url: string
  snippet: string
  domain: string
  source: string
  position: number
  score: number
}

/** 聚合搜索响应：兼容顶层平铺与 data 包裹两种结构 */
interface UapiResponse {
  code?: string
  message?: string
  total_results?: number
  results?: UapiResult[]
  data?: {
    results?: UapiResult[]
    sources?: Array<{ name: string; status: string; result_count: number }>
    process_time_ms?: number
  }
}

/**
 * Uapis 搜索聚合 Provider
 *
 * - POST {baseUrl}/api/v1/search/aggregate 聚合多搜索引擎
 * - 需要 apiKey（密钥）
 * - 支持分页（page 参数）
 * - 不含二级解析（原 tomarkdown 付费线已删除，2026-09-07）：中转页正文提取
 *   统一走 pageLinkHarvester 免费线（PanCrawlService.runTask 的页面探索线）
 */
export class UapiProvider implements PanCrawlSearchProvider {
  private readonly apiKey: string
  private readonly baseUrl: string
  private readonly limit: number
  private readonly timeoutMs: number
  private readonly siteFilters: string[]
  private readonly fetchImpl?: typeof fetch

  constructor(options: UapiProviderOptions) {
    if (!options.apiKey) throw new Error('UapiProvider: apiKey 不能为空')
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl || 'https://uapis.cn/api/v1/search/aggregate'
    this.limit = Math.min(50, Math.max(1, options.limit || 10))
    this.timeoutMs = options.timeoutMs || 20000
    this.siteFilters = (options.siteFilters || []).filter(d => typeof d === 'string' && d.trim()).map(d => d.trim())
    this.fetchImpl = options.fetchImpl
  }

  async search(query: string, page: number, suffix?: string): Promise<SearchPage> {
    let results: SearchResult[]
    if (this.siteFilters.length > 0) {
      // 站内搜索模式：逐站并发 site: 搜索。站内搜索用纯关键词（忽略 suffix）——
      // 资源站本身全是网盘内容，拼上"网盘 夸克"等后缀反而把站内匹配杀死导致空结果
      const bareQuery = suffix ? query.replace(suffix, '').trim() : query
      const settled = await Promise.allSettled(
        this.siteFilters.map(domain => this.searchAggregate(`${bareQuery} site:${domain}`, page))
      )
      const seen = new Set<string>()
      results = settled
        .filter((r): r is PromiseFulfilledResult<SearchResult[]> => r.status === 'fulfilled')
        .flatMap(r => r.value)
        .filter(r => {
          if (!r.url || seen.has(r.url)) return false
          seen.add(r.url)
          return true
        })

      // 站内全空兜底：退回普通聚合搜索（带 suffix），避免空手
      if (results.length === 0) {
        detailOnlyLogger.trace(`[UapiProvider.search] 站内搜索全部为空，回退普通聚合搜索: ${query}`)
        results = await this.searchAggregate(query, page)
      }
    } else {
      results = await this.searchAggregate(query, page)
    }

    return {
      results,
      searchUrl: `Uapi: ${query}`,
      page
    }
  }

  /** 聚合搜索：解析顶层平铺 / data 包裹两种响应结构 */
  private async searchAggregate(query: string, page: number): Promise<SearchResult[]> {
    const response = await requestWithTimeout(
      this.baseUrl,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // uapis 鉴权方式：OAuth Bearer Token（key 走 header；旧 body 方式被识别为访客 40次/天）
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          query,
          limit: this.limit,
          page: Math.max(1, page)
        })
      },
      this.timeoutMs,
      this.fetchImpl || fetch
    )

    // uapis 免费层限流：HTTP 429 + code=RATE_LIMIT_EXCEEDED（每日次数上限，次日 0 点重置）
    if (response.status === 429) {
      throw new RateLimitError('uapis', '搜索额度已用尽（RATE_LIMIT_EXCEEDED，每日上限次日重置）')
    }
    if (!response.ok) {
      throw new Error(`Uapi 请求失败: HTTP ${response.status}`)
    }

    const json = (await response.json()) as UapiResponse

    if (json.code && json.code !== 'SUCCESS') {
      if (json.code === 'RATE_LIMIT_EXCEEDED') {
        throw new RateLimitError('uapis', '搜索额度已用尽（RATE_LIMIT_EXCEEDED，每日上限次日重置）')
      }
      throw new Error(`Uapi 错误: ${json.code} - ${json.message}`)
    }

    const list = json.data?.results ?? json.results ?? []
    return list.map(item => ({
      title: item.title || '',
      url: item.url || '',
      snippet: item.snippet || ''
    }))
  }
}
