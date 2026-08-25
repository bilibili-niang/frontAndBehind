import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { detectPlatform, type SharePlatform } from '@/config/shareEnums'

type CandidateSource = 'search_title' | 'search_snippet' | 'search_url' | 'page_html'

interface SearchResult {
  title: string
  url: string
  snippet: string
}

interface CandidateLink {
  url: string
  sources: Set<CandidateSource>
  searchTitle: string
  searchUrl: string
  searchSnippet: string
}

interface Row {
  keyword: string
  searchTitle: string
  searchUrl: string
  searchSnippet: string
  candidateUrl: string | null
  candidateSources: string
  platform: SharePlatform | null
  extractCode: string | null
  pageStatus: number | null
  pageTitle: string | null
  error: string | null
}

const timeoutMs = 10_000
const keyword = process.argv.slice(2).join(' ').trim() || '夸克网盘 资源'
const serpApiKey = process.env.SERPAPI_KEY?.trim()
const serpApiEngine = process.env.SERPAPI_ENGINE?.trim() || 'google'
const serpApiEndpoint = process.env.SERPAPI_ENDPOINT?.trim() || 'https://serpapi.com/search.json'
const maxResults = Math.min(Math.max(Number(process.env.SERPAPI_NUM || 20), 1), 100)

function fail(message: string): never {
  console.error(`[pan-search-demo] ${message}`)
  process.exit(1)
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractCode(text: string): string | null {
  const match = text.match(/(?:提取码|密码|访问码|提取密码|code)\s*[:：]?\s*([a-z0-9]{4,8})/i)
  return match?.[1] || null
}

function normalizeUrl(rawUrl: string): string | null {
  const cleaned = rawUrl.trim().replace(/[.,!?;:]+$/g, '')
  try {
    const url = new URL(cleaned)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

function isPanShareUrl(url: string): boolean {
  return [
    /^https?:\/\/(?:www\.)?(?:aliyundrive|alipan)\.com\/s\/[a-z0-9_-]+/i,
    /^https?:\/\/pan\.quark\.cn\/s\/[a-z0-9_-]+/i,
    /^https?:\/\/pan\.baidu\.com\/s\/[a-z0-9?=&_-]+/i,
    /^https?:\/\/pan\.xunlei\.com\/s\/[a-z0-9_-]+/i,
    /^https?:\/\/115\.com\/s\/[a-z0-9_-]+/i,
    /^https?:\/\/www\.123pan\.com\/s\/[a-z0-9_-]+/i
  ].some((pattern) => pattern.test(url))
}

function extractUrlsFromText(text: string): string[] {
  const candidates = text.match(/https?:\/\/[^\s<>'"，。；、)）]+/gi) || []
  const urls = new Set<string>()
  for (const candidate of candidates) {
    const url = normalizeUrl(candidate)
    if (url) urls.add(url)
  }
  return [...urls]
}

function extractPanLinksFromText(text: string, source: CandidateSource, existing: CandidateLink[], searchMeta: Omit<CandidateLink, 'url' | 'sources'>): CandidateLink[] {
  const map = new Map<string, CandidateLink>()
  for (const item of existing) map.set(item.url, item)

  for (const url of extractUrlsFromText(text)) {
    if (!isPanShareUrl(url)) continue
    const current = map.get(url)
    if (current) {
      current.sources.add(source)
      continue
    }
    map.set(url, {
      url,
      sources: new Set([source]),
      searchTitle: searchMeta.searchTitle,
      searchUrl: searchMeta.searchUrl,
      searchSnippet: searchMeta.searchSnippet
    })
  }

  return [...map.values()]
}

async function fetchText(url: string, headers: Record<string, string>): Promise<{ status: number; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal, headers })
    return { status: response.status, text: await response.text() }
  } finally {
    clearTimeout(timer)
  }
}

async function requestSearchResults(): Promise<{ searchUrl: string; results: SearchResult[] }> {
  if (!serpApiKey) fail('未配置 SERPAPI_KEY，请先设置 SerpAPI Key')

  const url = new URL(serpApiEndpoint)
  url.searchParams.set('engine', serpApiEngine)
  url.searchParams.set('q', keyword)
  url.searchParams.set('num', String(maxResults))
  url.searchParams.set('hl', process.env.SERPAPI_LANGUAGE?.trim() || 'zh-CN')
  url.searchParams.set('gl', process.env.SERPAPI_COUNTRY?.trim() || 'cn')
  url.searchParams.set('api_key', serpApiKey)

  const response = await fetchText(url.toString(), { accept: 'application/json' })
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`SerpAPI 返回 HTTP ${response.status}`)
  }

  let payload: any
  try {
    payload = JSON.parse(response.text)
  } catch {
    throw new Error('SerpAPI 返回内容不是合法 JSON')
  }
  if (payload.error) throw new Error(`SerpAPI 请求失败：${payload.error}`)

  const results = Array.isArray(payload.organic_results)
    ? payload.organic_results
      .map((item: any) => ({
        title: typeof item?.title === 'string' ? item.title.trim() : '',
        url: typeof item?.link === 'string' ? item.link.trim() : '',
        snippet: typeof item?.snippet === 'string' ? item.snippet.trim() : ''
      }))
      .filter((item: SearchResult) => item.title && item.url)
    : []

  return { searchUrl: url.toString().replace(serpApiKey, '[REDACTED]'), results }
}

async function verifySharePage(url: string): Promise<{ status: number; title: string | null; html: string }> {
  const response = await fetchText(url, {
    accept: 'text/html,application/xhtml+xml',
    'user-agent': 'Mozilla/5.0 (compatible; PanSearchDemo/1.0)'
  })
  const titleMatch = response.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return { status: response.status, title: titleMatch ? decodeHtml(titleMatch[1]) : null, html: response.text }
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
}

function writeCsv(rows: Row[]): string {
  const headers = [
    'keyword',
    'searchTitle',
    'searchUrl',
    'searchSnippet',
    'candidateUrl',
    'candidateSources',
    'platform',
    'extractCode',
    'pageStatus',
    'pageTitle',
    'error'
  ]
  const lines = [headers.join(',')]
  for (const row of rows) lines.push(headers.map((header) => csvCell(row[header as keyof Row])).join(','))
  const filePath = resolve(process.cwd(), 'pan-search-results.csv')
  writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8')
  return filePath
}

async function main() {
  if (keyword.length > 100) fail('搜索关键词长度不能超过 100 个字符')

  try {
    const { searchUrl, results: sourceResults } = await requestSearchResults()
    const candidateMap = new Map<string, CandidateLink>()
    const rows: Row[] = []

    for (const source of sourceResults) {
      const baseText = `${source.title}\n${source.snippet}`
      const searchMeta = {
        searchTitle: source.title,
        searchUrl: source.url,
        searchSnippet: source.snippet
      }

      // 1) 搜索结果 URL 本身
      const normalizedUrl = normalizeUrl(source.url)
      if (normalizedUrl && isPanShareUrl(normalizedUrl)) {
        const current = candidateMap.get(normalizedUrl)
        if (current) current.sources.add('search_url')
        else candidateMap.set(normalizedUrl, { url: normalizedUrl, sources: new Set(['search_url']), ...searchMeta })
      }

      // 2) 搜索结果标题 / 摘要
      const fromSnippet = extractPanLinksFromText(baseText, 'search_snippet', [...candidateMap.values()], searchMeta)
      candidateMap.clear()
      for (const item of fromSnippet) candidateMap.set(item.url, item)

      // 3) 源页面正文（如果不是直接分享链接，先抓页面）
      try {
        const page = await fetchText(source.url, {
          accept: 'text/html,application/xhtml+xml',
          'user-agent': 'Mozilla/5.0 (compatible; PanSearchDemo/1.0)'
        })
        const pageText = decodeHtml(page.text)
        const fromPage = extractPanLinksFromText(pageText, 'page_html', [...candidateMap.values()], searchMeta)
        candidateMap.clear()
        for (const item of fromPage) candidateMap.set(item.url, item)
      } catch {
        // 源页面抓取失败时不影响后续候选链接验证
      }
    }

    let panLinkCount = 0
    for (const candidate of candidateMap.values()) {
      const sources = [...candidate.sources].join('|')
      try {
        const page = await verifySharePage(candidate.url)
        rows.push({
          keyword,
          searchTitle: candidate.searchTitle,
          searchUrl: candidate.searchUrl,
          searchSnippet: candidate.searchSnippet,
          candidateUrl: candidate.url,
          candidateSources: sources,
          platform: detectPlatform(candidate.url),
          extractCode: extractCode(`${candidate.searchTitle} ${candidate.searchSnippet}`),
          pageStatus: page.status,
          pageTitle: page.title,
          error: null
        })
        panLinkCount++
      } catch (error) {
        rows.push({
          keyword,
          searchTitle: candidate.searchTitle,
          searchUrl: candidate.searchUrl,
          searchSnippet: candidate.searchSnippet,
          candidateUrl: candidate.url,
          candidateSources: sources,
          platform: detectPlatform(candidate.url),
          extractCode: extractCode(`${candidate.searchTitle} ${candidate.searchSnippet}`),
          pageStatus: null,
          pageTitle: null,
          error: error instanceof Error ? error.message : String(error)
        })
      }
    }

    // 输出未命中的搜索结果，方便人工核验
    for (const source of sourceResults) {
      const found = rows.some((row) => row.searchUrl === source.url)
      if (!found) {
        rows.push({
          keyword,
          searchTitle: source.title,
          searchUrl: source.url,
          searchSnippet: source.snippet,
          candidateUrl: null,
          candidateSources: '',
          platform: null,
          extractCode: extractCode(`${source.title} ${source.snippet}`),
          pageStatus: null,
          pageTitle: null,
          error: '标题/摘要/正文未提取到具体网盘分享链接'
        })
      }
    }

    const csvPath = writeCsv(rows)
    console.log(JSON.stringify({
      keyword,
      searchEngine: serpApiEngine,
      searchUrl,
      csvPath,
      stats: {
        sourceResults: sourceResults.length,
        panLinkCount,
        verifiedResults: rows.filter((row) => row.candidateUrl !== null).length
      },
      rows
    }, null, 2))
  } catch (error) {
    fail(`SerpAPI 搜索失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

void main()
