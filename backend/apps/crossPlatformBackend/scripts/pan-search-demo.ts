import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { detectPlatform, type SharePlatform } from '@/config/shareEnums'

console.log('process.env')
console.log(process.env)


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
  contexts: string[]
  score: number
}

interface Row {
  keyword: string
  searchTitle: string
  searchUrl: string
  searchSnippet: string
  candidateUrl: string | null
  candidateSources: string
  candidateScore: number | null
  candidateRank: number | null
  platform: SharePlatform | null
  extractCode: string | null
  pageStatus: number | null
  pageTitle: string | null
  error: string | null
}

interface ExtractedUrl {
  url: string
  context: string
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
    /^https?:\/\/(?:www\.)?123pan\.com\/s\/[a-z0-9_-]+/i
  ].some((pattern) => pattern.test(url))
}

function extractUrlsWithContext(text: string): ExtractedUrl[] {
  const urlPattern = /https?:\/\/[^\s<>'"，。；、)）]+/gi
  const results: ExtractedUrl[] = []
  for (const match of text.matchAll(urlPattern)) {
    const rawUrl = match[0]
    const url = normalizeUrl(rawUrl)
    if (!url) continue

    const start = Math.max(0, (match.index || 0) - 120)
    const end = Math.min(text.length, (match.index || 0) + rawUrl.length + 120)
    const context = text.slice(start, end).replace(/\s+/g, ' ').trim()
    results.push({ url, context })
  }
  return results
}

function getPlatformKeywords(platform: SharePlatform): string[] {
  switch (platform) {
    case 'ALIYUN':
      return ['阿里云盘', '阿里云', 'alipan', 'aliyundrive']
    case 'QUARK':
      return ['夸克网盘', '夸克', 'quark']
    case 'BAIDU':
      return ['百度网盘', '百度云', 'pan.baidu', 'baidu']
    case 'XUNLEI':
      return ['迅雷', 'xunlei']
    case 'PAN_115':
      return ['115', '115网盘']
    case 'LANZOU':
      return ['蓝奏', 'lanzou']
    case 'PAN_123':
      return ['123网盘', '123pan']
    case 'ONEDRIVE':
      return ['onedrive', 'sharepoint', '微软网盘']
    case 'GOOGLE':
      return ['google drive', '谷歌云盘', 'drive.google.com']
    default:
      return []
  }
}

const SHARE_CUE_PATTERN = /(链接|分享|网盘|资源|提取码|密码|访问码|下载)/i
const NEGATIVE_PATTERN = /(404|不存在|已失效|error|not found|无法访问)/i

function hasPlatformContext(context: string, platform: SharePlatform): boolean {
  return getPlatformKeywords(platform).some((keyword) => context.toLowerCase().includes(keyword.toLowerCase()))
}

function getKeywordTargetPlatform(keywordText: string): SharePlatform | null {
  const lower = keywordText.toLowerCase()
  if (/(夸克|quark)/i.test(lower)) return 'QUARK'
  if (/(阿里云盘|alipan|aliyundrive)/i.test(lower)) return 'ALIYUN'
  if (/(百度|pan.baidu)/i.test(lower)) return 'BAIDU'
  if (/(迅雷|xunlei)/i.test(lower)) return 'XUNLEI'
  if (/(115|115网盘)/i.test(lower)) return 'PAN_115'
  if (/(蓝奏|lanzou)/i.test(lower)) return 'LANZOU'
  if (/(123网盘|123pan)/i.test(lower)) return 'PAN_123'
  if (/(onedrive|sharepoint|微软网盘)/i.test(lower)) return 'ONEDRIVE'
  if (/(google drive|谷歌云盘|drive.google.com)/i.test(lower)) return 'GOOGLE'
  return null
}

function getPlatformPriority(platform: SharePlatform, targetPlatform: SharePlatform | null): number {
  if (!targetPlatform) return 0
  if (platform === targetPlatform) return 80
  if (targetPlatform === 'QUARK' && platform === 'ALIYUN') return 18
  if (targetPlatform === 'ALIYUN' && platform === 'QUARK') return 12
  if ((targetPlatform === 'BAIDU' || targetPlatform === 'XUNLEI') && (platform === 'BAIDU' || platform === 'XUNLEI')) return 12
  if (targetPlatform === 'PAN_123' && platform === 'PAN_123') return 80
  return -18
}

function scoreCandidate(source: CandidateSource, url: string, context: string, keywordText: string): number {
  const platform = detectPlatform(url)
  const targetPlatform = getKeywordTargetPlatform(keywordText)
  let score = 0

  const sourceWeight: Record<CandidateSource, number> = {
    search_url: 120,
    search_snippet: 95,
    search_title: 60,
    page_html: 45
  }
  score += sourceWeight[source]

  score += getPlatformPriority(platform, targetPlatform)
  if (platform !== 'OTHER') score += 10
  if (targetPlatform && platform === targetPlatform) score += 15
  if (SHARE_CUE_PATTERN.test(context)) score += 10
  if (hasPlatformContext(context, platform)) score += 20
  if (targetPlatform && hasPlatformContext(context, targetPlatform)) score += 25
  if (NEGATIVE_PATTERN.test(context)) score -= 40

  if (source === 'search_url') score += 20
  if (source === 'search_snippet' && SHARE_CUE_PATTERN.test(context)) score += 15
  if (source === 'page_html') {
    if (SHARE_CUE_PATTERN.test(context)) score += 10
    else score -= 20
  }

  if (/\bpwd=|\b提取码\b/i.test(context)) score += 12
  if (/(?:pan\.quark\.cn|aliyundrive|alipan|pan\.baidu\.com|pan\.xunlei\.com|123pan\.com|115\.com)/i.test(context)) score += 8

  return score
}

function updateCandidate(
  map: Map<string, CandidateLink>,
  source: CandidateSource,
  url: string,
  context: string,
  searchMeta: Omit<CandidateLink, 'url' | 'sources' | 'contexts' | 'score'>
): void {
  const current = map.get(url)
  const occurrenceScore = scoreCandidate(source, url, context, searchMeta.searchTitle)

  if (current) {
    current.sources.add(source)
    current.contexts.push(context)
    current.score = Math.max(current.score, occurrenceScore)
    return
  }

  map.set(url, {
    url,
    sources: new Set([source]),
    contexts: [context],
    score: occurrenceScore,
    ...searchMeta
  })
}

function addCandidatesFromText(
  text: string,
  source: CandidateSource,
  map: Map<string, CandidateLink>,
  searchMeta: Omit<CandidateLink, 'url' | 'sources' | 'contexts' | 'score'>
): void {
  for (const item of extractUrlsWithContext(text)) {
    if (!isPanShareUrl(item.url)) continue

    if (source === 'page_html') {
      const platform = detectPlatform(item.url)
      if (!SHARE_CUE_PATTERN.test(item.context) && !hasPlatformContext(item.context, platform)) continue
    }

    updateCandidate(map, source, item.url, item.context, searchMeta)
  }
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
    'candidateScore',
    'candidateRank',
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

function toCandidateSourcesText(sources: Set<CandidateSource>): string {
  return [...sources].sort().join('|')
}

async function main() {
  if (keyword.length > 100) fail('搜索关键词长度不能超过 100 个字符')

  try {
    const { searchUrl, results: sourceResults } = await requestSearchResults()
    const candidateMap = new Map<string, CandidateLink>()

    for (const source of sourceResults) {
      const baseText = `${source.title}\n${source.snippet}`
      const searchMeta = {
        searchTitle: source.title,
        searchUrl: source.url,
        searchSnippet: source.snippet
      }

      const normalizedUrl = normalizeUrl(source.url)
      if (normalizedUrl && isPanShareUrl(normalizedUrl)) {
        updateCandidate(candidateMap, 'search_url', normalizedUrl, `${source.title} ${source.snippet}`, searchMeta)
      }

      addCandidatesFromText(source.title, 'search_title', candidateMap, searchMeta)
      addCandidatesFromText(baseText, 'search_snippet', candidateMap, searchMeta)

      try {
        const page = await fetchText(source.url, {
          accept: 'text/html,application/xhtml+xml',
          'user-agent': 'Mozilla/5.0 (compatible; PanSearchDemo/1.0)'
        })
        const pageText = decodeHtml(page.text)
        addCandidatesFromText(pageText, 'page_html', candidateMap, searchMeta)
      } catch {
        // 源页面抓取失败时不影响后续候选链接验证
      }
    }

    const sortedCandidates = [...candidateMap.values()]
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score
        if (right.sources.size !== left.sources.size) return right.sources.size - left.sources.size
        return left.url.localeCompare(right.url)
      })

    const filteredCandidates: CandidateLink[] = []
    const sourcePlatformCount = new Map<string, number>()

    for (const candidate of sortedCandidates) {
      const platform = detectPlatform(candidate.url)
      const sourceKey = `${candidate.searchUrl}::${platform}`
      const currentCount = sourcePlatformCount.get(sourceKey) || 0
      const isPageOnly = candidate.sources.size === 1 && candidate.sources.has('page_html')
      const maxPerSource = isPageOnly ? 1 : 2

      if (currentCount >= maxPerSource) continue
      sourcePlatformCount.set(sourceKey, currentCount + 1)
      filteredCandidates.push(candidate)

      if (filteredCandidates.length >= Math.max(20, maxResults)) break
    }

    const rows: Row[] = []
    let panLinkCount = 0

    for (const [index, candidate] of filteredCandidates.entries()) {
      const sources = toCandidateSourcesText(candidate.sources)
      const combinedText = [candidate.searchTitle, candidate.searchSnippet, ...candidate.contexts].join(' ')
      try {
        const page = await verifySharePage(candidate.url)
        rows.push({
          keyword,
          searchTitle: candidate.searchTitle,
          searchUrl: candidate.searchUrl,
          searchSnippet: candidate.searchSnippet,
          candidateUrl: candidate.url,
          candidateSources: sources,
          candidateScore: candidate.score,
          candidateRank: index + 1,
          platform: detectPlatform(candidate.url),
          extractCode: extractCode(combinedText),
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
          candidateScore: candidate.score,
          candidateRank: index + 1,
          platform: detectPlatform(candidate.url),
          extractCode: extractCode(combinedText),
          pageStatus: null,
          pageTitle: null,
          error: error instanceof Error ? error.message : String(error)
        })
      }
    }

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
          candidateScore: null,
          candidateRank: null,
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
        candidateCount: candidateMap.size,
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
