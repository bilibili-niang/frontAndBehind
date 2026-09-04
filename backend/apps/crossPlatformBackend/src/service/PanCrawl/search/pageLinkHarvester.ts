/**
 * 页面探索线：fetch 搜索结果页 → cheerio 解析 → 提取网盘链接候选文本
 *
 * 从 .temp/pan-crawl-pipeline-demo.ts 回迁（2026-09-04）：
 * - 正文容器定向提取（信噪比高）+ 全页链接兜底 + 正文文本参与提码线索
 * - 产出的候选文本复用 panLinkExtractor 的清洗/去重/平台识别链路，
 *   通过扩展 extractPanLinks 输入类型无缝接入现有管线
 * - 探索是增强项：单页失败/超时静默跳过，绝不阻塞爬取主流程
 */
import * as cheerio from 'cheerio'
import type { SearchResult } from './types'

const FETCH_TIMEOUT_MS = 12_000
const MAX_PAGES_PER_KEYWORD = 6

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

/** 与 panLinkChecker 一致：identity 规避 undici 解压失败 */
const FETCH_HEADERS: Record<string, string> = {
  'user-agent': DESKTOP_UA,
  accept: 'text/html,application/xhtml+xml',
  'accept-language': 'zh-CN,zh;q=0.8',
  'accept-encoding': 'identity'
}

/** 正文中无网盘价值的站点（新闻/门户/视频站等） */
const JUNK_URL =
  /gov\.cn|edu\.cn|news\.|weibo\.com|bilibili\.com|zhihu\.com|baijiahao|163\.com|sohu\.com|qq\.com/i

/** 正文容器选择器优先级：常见 CMS 正文容器 → article */
const CONTENT_SELECTORS = [
  '.article-content', '.content', '#content', '.post-content', '.entry-content',
  '.article-body', '.detail', '.main-content', 'article'
]

const detectCharset = (contentType: string | null, buf: Uint8Array): string => {
  const fromHeader = contentType?.match(/charset=([\w-]+)/i)?.[1]
  if (fromHeader) return fromHeader.toLowerCase()
  const head = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 2048))
  const fromMeta =
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || head.match(/charset=([\w-]+)/i)?.[1]
  return (fromMeta || 'utf-8').toLowerCase()
}

async function fetchHtml(url: string): Promise<{ status: number; html: string } | null> {
  try {
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    })
    const buf = new Uint8Array(await res.arrayBuffer())
    const charset = detectCharset(res.headers.get('content-type'), buf)
    let html: string
    try {
      html = new TextDecoder(charset, { fatal: false }).decode(buf)
    } catch {
      html = new TextDecoder('utf-8', { fatal: false }).decode(buf)
    }
    return { status: res.status, html }
  } catch {
    return null
  }
}

interface ParsedPage {
  /** 正文容器内链接（定向，信噪比高） */
  contentHrefs: string[]
  /** 全页链接（兜底） */
  allHrefs: string[]
  /** 正文可见文本（提码/关键词线索） */
  text: string
}

export function parseHtmlWithCheerio(html: string): ParsedPage {
  const $ = cheerio.load(html)
  $('script, style, noscript, template, svg').remove()

  const collectHrefs = (scope: cheerio.Cheerio<any>): string[] => {
    const out: string[] = []
    scope.find('a[href]').each((_i, el) => {
      const href = $(el).attr('href')
      if (href) out.push(href)
    })
    return out
  }

  let contentHrefs: string[] = []
  for (const sel of CONTENT_SELECTORS) {
    const container = $(sel).first()
    if (container.length && container.find('a[href]').length >= 3) {
      contentHrefs = collectHrefs(container)
      break
    }
  }

  return {
    contentHrefs,
    allHrefs: collectHrefs($('body')),
    text: $('body').text().replace(/\s+/g, ' ').slice(0, 8000)
  }
}

/**
 * 页面探索：对搜索结果页做 fetch + cheerio 解析，产出"页面 HTML 线"候选。
 * 返回的候选以 SearchResult 形态（url=来源页, title/snippet 拼接提取文本）交回
 * extractPanLinks 统一清洗提链，source 标记为 search_url 的补充线。
 */
export async function harvestPageCandidates(results: SearchResult[]): Promise<SearchResult[]> {
  const candidates = results
    .filter(r => /^https?:\/\//.test(r.url) && !JUNK_URL.test(r.url))
    .slice(0, MAX_PAGES_PER_KEYWORD)

  const harvested: SearchResult[] = []
  for (const r of candidates) {
    const page = await fetchHtml(r.url)
    if (!page || page.status !== 200) continue
    try {
      const parsed = parseHtmlWithCheerio(page.html)
      // 正文容器链接优先，全页链接兜底；正文文本附带（参与提码线索）
      const texts = [
        parsed.contentHrefs.filter(x => /^https?:\/\//i.test(x)).join(' '),
        `${parsed.allHrefs.filter(x => /^https?:\/\//i.test(x)).join(' ')} ${parsed.text}`
      ].filter(Boolean)
      if (texts.length) {
        harvested.push({
          url: r.url,
          title: parsedTitle(page.html) || r.title,
          snippet: '',
          pageHtml: texts.join('\n')
        })
      }
    } catch {
      // 解析失败静默跳过
    }
  }
  return harvested
}

function parsedTitle(html: string): string {
  const m = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)
  return m ? m[1].replace(/\s+/g, ' ').trim() : ''
}
