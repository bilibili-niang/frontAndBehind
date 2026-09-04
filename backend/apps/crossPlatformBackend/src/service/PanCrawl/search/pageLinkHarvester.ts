/**
 * 页面探索线：fetch 搜索结果页 → cheerio 解析 → 提取网盘链接候选文本
 *
 * 从 .temp/pan-crawl-pipeline-demo.ts 回迁（2026-09-04）：
 * - 正文容器定向提取（信噪比高）+ 全页链接兜底 + 正文文本参与提码线索
 * - 产出的候选文本复用 panLinkExtractor 的清洗/去重/平台识别链路，
 *   通过扩展 extractPanLinks 输入类型无缝接入现有管线
 * - 探索是增强项：单页失败/超时静默跳过，绝不阻塞爬取主流程
 *
 * 2026-09-04 工程化收敛（合并 bingProvider 内已删除的 deepParse 线）：
 * - UA/超时/编码/标题 四件套收敛到 httpUtil（原与 htmlPageParser 逐行重复）
 * - 候选按 URL 去重（原 SERP 非 junk 不足 6 条时，bing 伪结果与原结果同 URL
 *   会被重复抓甚至三抓）；"网盘关键词优先"排序自 bing deepParse 迁入
 * - 串行抓取改 3 路受控并发（对齐原 bing 线行为，6 页约 12s → 约 4s）
 */
import * as cheerio from 'cheerio'
import type { SearchResult } from './types'
import { fetchWithTimeout, detectCharset, decodeBody, extractHtmlTitle } from './httpUtil'

const FETCH_TIMEOUT_MS = 12_000
const MAX_PAGES_PER_KEYWORD = 6
/** 受控并发（防目标站频控） */
const CONCURRENCY = 3

/** 正文中无网盘价值的站点（新闻/门户/视频站等） */
const JUNK_URL =
  /gov\.cn|edu\.cn|news\.|weibo\.com|bilibili\.com|zhihu\.com|baijiahao|163\.com|sohu\.com|qq\.com/i

/** 标题/摘要带网盘关键词的页面优先探索（自 bing deepParse 迁入，保证提链量不因合并下降） */
const PAN_HINT =
  /网盘|云盘|夸克|百度盘|阿里|蓝奏|迅雷|115|天翼|资源|下载|高清|1080|4k|quark|baidu|aliyun|alipan|lanzou|xunlei|123pan/i

/** 正文容器选择器优先级：常见 CMS 正文容器 → article */
const CONTENT_SELECTORS = [
  '.article-content', '.content', '#content', '.post-content', '.entry-content',
  '.article-body', '.detail', '.main-content', 'article'
]

async function fetchHtml(url: string): Promise<{ status: number; html: string } | null> {
  try {
    const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS)
    const buf = new Uint8Array(await res.arrayBuffer())
    const charset = detectCharset(res.headers.get('content-type'), buf)
    return { status: res.status, html: decodeBody(buf, charset) }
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
  // 候选筛选：合法 URL + 非垃圾站 + 按 URL 去重 + 网盘关键词优先 + 截断上限
  const seenUrl = new Set<string>()
  const candidates = results
    .filter(r => {
      if (!/^https?:\/\//.test(r.url) || JUNK_URL.test(r.url) || seenUrl.has(r.url)) return false
      seenUrl.add(r.url)
      return true
    })
    .sort((a, b) => Number(PAN_HINT.test(b.title + b.snippet)) - Number(PAN_HINT.test(a.title + a.snippet)))
    .slice(0, MAX_PAGES_PER_KEYWORD)

  // 受控并发池：超过 CONCURRENCY 的排队等待，防目标站频控
  const harvested: SearchResult[] = []
  let cursor = 0
  const workers = Array.from({ length: Math.min(CONCURRENCY, candidates.length) }, async () => {
    while (cursor < candidates.length) {
      const index = cursor
      cursor += 1
      const r = candidates[index]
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
            title: extractHtmlTitle(page.html) || r.title,
            snippet: '',
            pageHtml: texts.join('\n')
          })
        }
      } catch {
        // 解析失败静默跳过
      }
    }
  })
  await Promise.all(workers)
  return harvested
}
