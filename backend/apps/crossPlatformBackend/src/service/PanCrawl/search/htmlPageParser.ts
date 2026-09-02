import type { SearchResult } from './types'
import { detailOnlyLogger } from '../../../config/log4j'

/**
 * 通用 HTML 页面二级解析器（零 API 依赖）
 *
 * 直接 fetch 页面原始 HTML，剥掉 script/style 噪音后提取全部 <a href>，
 * 拼成伪 SearchResult.snippet 交给 extractPanLinks 统一提取网盘直链。
 * 相比 uapis 的 tomarkdown 异步转换：免费、无限流、无需轮询；
 * 代价是 HTML 更脏（需剥噪音）且老站可能是 GBK 编码（TextDecoder 解码，失败跳过）。
 */
export interface HtmlPageParserOptions {
  /** 单页请求超时（毫秒） */
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

const DEFAULT_TIMEOUT_MS = 12000

/** 剥掉对提链无意义的噪音块，避免 script 里的假 URL 干扰 */
const stripNoise = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')

/** 从 HTML 的 <a href> 提取全部链接（正文裸文本 URL 由 extractPanLinks 的正则兜底） */
const extractHrefs = (html: string): string[] => {
  const hrefs: string[] = []
  const matcher = /<a[^>]+href=["']([^"']+)["']/gi
  let match: RegExpExecArray | null
  while ((match = matcher.exec(html))) hrefs.push(match[1])
  return hrefs
}

/** 从 HTML <title> 提取页面标题 */
const extractTitle = (html: string): string => {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return (match ? match[1] : '').replace(/\s+/g, ' ').trim()
}

/** 检测响应 charset（Content-Type header 优先，回落 meta 标签），统一小写；默认 utf-8 */
const detectCharset = (contentType: string | null, htmlBuffer: Uint8Array): string => {
  const fromHeader = contentType?.match(/charset=([\w-]+)/i)?.[1]
  if (fromHeader) return fromHeader.toLowerCase()
  // meta charset 在前 2KB 内
  const head = new TextDecoder('utf-8', { fatal: false }).decode(htmlBuffer.slice(0, 2048))
  const fromMeta =
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || head.match(/charset=([\w-]+)/i)?.[1]
  return (fromMeta || 'utf-8').toLowerCase()
}

export class HtmlPageParser {
  private readonly timeoutMs: number
  private readonly fetchImpl?: typeof fetch

  constructor(options: HtmlPageParserOptions = {}) {
    this.timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS
    this.fetchImpl = options.fetchImpl
  }

  /**
   * 抓取并解析单个页面，返回伪 SearchResult（snippet = href 集合 + 正文文本片段）
   * 任何失败返回 null，由调用方静默跳过
   */
  async parse(pageUrl: string): Promise<SearchResult | null> {
    const fetchFn = this.fetchImpl || fetch
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const response = await fetchFn(pageUrl, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'zh-CN,zh;q=0.8'
        },
        signal: controller.signal,
        redirect: 'follow'
      })
      if (!response.ok) {
        detailOnlyLogger.trace(`[HtmlPageParser] 页面请求失败 HTTP ${response.status}: ${pageUrl}`)
        return null
      }

      const buffer = new Uint8Array(await response.arrayBuffer())
      const charset = detectCharset(response.headers.get('content-type'), buffer)

      let html: string
      try {
        html = new TextDecoder(charset, { fatal: false }).decode(buffer)
      } catch {
        html = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
      }

      const clean = stripNoise(html)
      const hrefs = extractHrefs(clean)
      // 正文可见文本（剥标签）取片段，补充 href 之外的裸文本链接与提取码线索（如 "提取码: xxxx"）
      const visibleText = clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 8000)

      detailOnlyLogger.trace(
        `[HtmlPageParser] 解析完成 charset=${charset} size=${(buffer.length / 1024).toFixed(0)}KB hrefs=${hrefs.length}: ${pageUrl}`
      )

      // href 集合拼进 snippet：extractPanLinks 的 collectTextUrls 会从中提网盘直链
      const snippet = `${hrefs.filter(h => /^https?:\/\//i.test(h)).join(' ')} ${visibleText}`
      if (!snippet.trim()) return null

      return {
        title: extractTitle(html) || pageUrl,
        url: pageUrl,
        snippet
      }
    } catch (error: any) {
      detailOnlyLogger.trace(`[HtmlPageParser] 解析异常: ${pageUrl} -> ${error?.message || error}`)
      return null
    } finally {
      clearTimeout(timer)
    }
  }
}
