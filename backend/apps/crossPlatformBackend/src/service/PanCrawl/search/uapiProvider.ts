import type { PanCrawlSearchProvider, SearchPage, SearchResult } from './types'
import { detailOnlyLogger } from '../../../config/log4j'

export interface UapiProviderOptions {
  apiKey: string
  /** 聚合搜索接口地址 */
  baseUrl?: string
  /** uapis.cn 站点根地址（用于派生网页转 Markdown 接口） */
  apiBase?: string
  limit?: number
  timeoutMs?: number
  /** 是否对搜索结果中的中转页做二级解析（网页转 Markdown 后从中提取网盘直链） */
  deepParse?: boolean
  /** 每页搜索结果中最多二级解析的中转页数量 */
  deepParseLimit?: number
  /** 单个二级解析任务的轮询超时（任务侧最长 60s） */
  deepParseTimeoutMs?: number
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

/** 网页转 Markdown 异步任务状态响应 */
interface TomarkdownStatus {
  task_id: string
  status: 'pending' | 'queued' | 'running' | 'processing' | 'completed' | 'failed' | 'timeout'
  progress?: number
  error?: string
  result?: {
    markdown: string
    size: number
  }
}

/**
 * Uapis 搜索聚合 Provider
 *
 * - POST {apiBase}/api/v1/search/aggregate 聚合多搜索引擎
 * - 需要 apiKey（密钥）
 * - 支持分页（page 参数）
 * - 可选二级解析：对结果中的资源站/论坛中转页调用
 *   POST {apiBase}/api/v1/web/tomarkdown/async 抓取页面正文（Markdown），
 *   正文塞入伪结果 snippet，交由 panLinkExtractor 统一提取网盘直链
 */
export class UapiProvider implements PanCrawlSearchProvider {
  private readonly apiKey: string
  private readonly baseUrl: string
  private readonly apiBase: string
  private readonly limit: number
  private readonly timeoutMs: number
  private readonly deepParse: boolean
  private readonly deepParseLimit: number
  private readonly deepParseTimeoutMs: number
  private readonly siteFilters: string[]
  private readonly fetchImpl?: typeof fetch

  constructor(options: UapiProviderOptions) {
    if (!options.apiKey) throw new Error('UapiProvider: apiKey 不能为空')
    this.apiKey = options.apiKey
    this.baseUrl = options.baseUrl || 'https://uapis.cn/api/v1/search/aggregate'
    this.apiBase = (options.apiBase || 'https://uapis.cn').replace(/\/+$/, '')
    this.limit = Math.min(50, Math.max(1, options.limit || 10))
    this.timeoutMs = options.timeoutMs || 20000
    this.deepParse = options.deepParse !== false
    this.deepParseLimit = Math.min(10, Math.max(1, options.deepParseLimit || 3))
    this.deepParseTimeoutMs = options.deepParseTimeoutMs || 75000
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

    // 二级解析：对中转页抓正文，产出伪结果供 extractPanLinks 提取
    if (this.deepParse) {
      const parsed = await this.deepParsePages(results)
      results.push(...parsed)
    }

    return {
      results,
      searchUrl: `Uapi: ${query}`,
      page
    }
  }

  /** 聚合搜索：解析顶层平铺 / data 包裹两种响应结构 */
  private async searchAggregate(query: string, page: number): Promise<SearchResult[]> {
    const fetchFn = this.fetchImpl || fetch
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const response = await fetchFn(this.baseUrl, {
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
        }),
        signal: controller.signal
      })

      if (!response.ok) {
        // uapis 免费层限流：HTTP 429 + code=RATE_LIMIT_EXCEEDED（每日次数上限，次日 0 点重置）
        if (response.status === 429) {
          throw new Error('uapis 搜索额度已用尽（429 RATE_LIMIT_EXCEEDED，每日上限次日重置）')
        }
        throw new Error(`Uapi 请求失败: HTTP ${response.status}`)
      }

      const json = (await response.json()) as UapiResponse

      if (json.code && json.code !== 'SUCCESS') {
        if (json.code === 'RATE_LIMIT_EXCEEDED') {
          throw new Error('uapis 搜索额度已用尽（429 RATE_LIMIT_EXCEEDED，每日上限次日重置）')
        }
        throw new Error(`Uapi 错误: ${json.code} - ${json.message}`)
      }

      const list = json.data?.results ?? json.results ?? []
      return list.map(item => ({
        title: item.title || '',
        url: item.url || '',
        snippet: item.snippet || ''
      }))
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * 二级解析：从搜索结果中挑选中转页（非网盘直链的普通网页），
   * 并发提交网页转 Markdown 任务并轮询，把正文塞进伪结果 snippet。
   * 候选优先级：title/snippet 含网盘关键词的页面优先（磁力站/BT 站正文无网盘直链，解析浪费额度）
   */
  private async deepParsePages(results: SearchResult[]): Promise<SearchResult[]> {
    const panHint = /网盘|云盘|夸克|百度盘|阿里|蓝奏|迅雷|115|天翼|移动云|quark|baidu|aliyun|alipan|lanzou|xunlei|123pan/i
    // 垃圾域名黑名单：政府/教育/门户资讯/社交平台页面不含网盘直链，解析纯浪费额度
    const junkHint = /gov\.cn|edu\.cn|\.gov\/|news\.|photo|weibo\.com|bilibili\.com|zhihu\.com|baijiahao|163\.com|sohu\.com|qq\.com/i
    const candidates = results
      .filter(r => r.url && /^https?:\/\//.test(r.url) && !junkHint.test(r.url))
      .sort((a, b) => Number(panHint.test(b.title + b.snippet)) - Number(panHint.test(a.title + a.snippet)))
      .slice(0, this.deepParseLimit)

    if (candidates.length === 0) return []

    const settled = await Promise.allSettled(candidates.map(r => this.fetchMarkdown(r.url)))
    const parsed: SearchResult[] = []
    detailOnlyLogger.trace(
      `[UapiProvider.deepParsePages] 候选 ${candidates.length} 页: ${candidates.map(c => c.url).join(', ')}`
    )

    settled.forEach((outcome, index) => {
      if (outcome.status !== 'fulfilled' || !outcome.value) return
      const { title, markdown } = outcome.value
      if (!markdown) return
      parsed.push({
        title: title || candidates[index].title,
        url: candidates[index].url,
        snippet: markdown
      })
    })

    return parsed
  }

  /**
   * 抓取单个页面正文：提交异步转换任务 → 轮询状态 → 返回 Markdown
   * 任一步骤失败返回 null，由调用方静默跳过
   */
  private async fetchMarkdown(pageUrl: string): Promise<{ title: string; markdown: string } | null> {
    const fetchFn = this.fetchImpl || fetch
    // uapis 鉴权：Bearer header（与 searchAggregate 一致）
    const authHeaders = { 'Authorization': `Bearer ${this.apiKey}` }
    try {
      // 1. 提交转换任务（参数走 query，key 走 Bearer header）
      const submitUrl = `${this.apiBase}/api/v1/web/tomarkdown/async?url=${encodeURIComponent(pageUrl)}`
      const submitRes = await fetchFn(submitUrl, { method: 'POST', headers: authHeaders })
      if (submitRes.status !== 200 && submitRes.status !== 202) {
        detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 提交失败 HTTP ${submitRes.status}: ${pageUrl}`)
        return null
      }
      const submitted = (await submitRes.json()) as TomarkdownStatus
      if (!submitted.task_id) {
        detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 提交无 task_id: ${JSON.stringify(submitted).slice(0, 200)}`)
        return null
      }

      // 2. 轮询任务状态（2s 间隔，最长 deepParseTimeoutMs）
      const deadline = Date.now() + this.deepParseTimeoutMs
      while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2000))

        const statusRes = await fetchFn(
          `${this.apiBase}/api/v1/web/tomarkdown/async/${submitted.task_id}`,
          { headers: authHeaders }
        )
        if (!statusRes.ok) {
          detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 轮询失败 HTTP ${statusRes.status}: ${submitted.task_id}`)
          continue
        }

        const status = (await statusRes.json()) as TomarkdownStatus
        if (status.status === 'completed' && status.result?.markdown) {
          detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 完成 size=${status.result.size}: ${pageUrl}`)
          return {
            title: this.extractFrontMatterTitle(status.result.markdown) || '',
            markdown: status.result.markdown
          }
        }
        if (status.status === 'failed' || status.status === 'timeout') {
          detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 任务${status.status}: ${pageUrl} err=${status.error || ''}`)
          return null
        }
      }
      detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 轮询超时: ${pageUrl}`)
      return null
    } catch (error: any) {
      detailOnlyLogger.trace(`[UapiProvider.fetchMarkdown] 异常: ${pageUrl} -> ${error?.message || error}`)
      return null
    }
  }

  /** 从 Markdown 的 YAML Front Matter 中提取 title 字段 */
  private extractFrontMatterTitle(markdown: string): string | null {
    const match = markdown.match(/^---\n[\s\S]*?^title:\s*['"]?(.+?)['"]?\s*$/m)
    return match ? match[1] : null
  }
}
