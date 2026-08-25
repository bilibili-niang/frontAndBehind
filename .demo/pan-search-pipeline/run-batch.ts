import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

interface SeedRow {
  source: string
  movieName: string
  searchQuery: string
}

interface SearchResult {
  title: string
  url: string
  snippet: string
}

interface ExtractedPanLink {
  url: string
  source: 'search_url' | 'search_text'
  searchTitle: string
}

interface BatchRow {
  batchIndex: number
  movieName: string
  searchQuery: string
  searchUrl: string
  resultCount: number
  panLinkCount: number
  topTitles: string[]
  topUrls: string[]
  panLinks: string[]
  error: string | null
}

const BATCH_SIZE = 5
const TIMEOUT_MS = 15_000

const ROOT_DIR = resolve(__dirname)
const INPUT_CSV = resolve(ROOT_DIR, 'movie-keyword-seeds.csv')
const OUTPUT_DIR = resolve(ROOT_DIR, 'output')
const LOG_DIR = resolve(ROOT_DIR, 'logs')

const serpApiKey = process.env.SERPAPI_KEY?.trim()
const serpApiEngine = process.env.SERPAPI_ENGINE?.trim() || 'google'
const serpApiEndpoint = process.env.SERPAPI_ENDPOINT?.trim() || 'https://serpapi.com/search.json'
const maxResults = Math.min(Math.max(Number(process.env.SERPAPI_NUM || 10), 1), 20)

function ensureDir(dir: string) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

function fail(message: string): never {
  log(`[FATAL] ${message}`)
  process.exit(1)
}

function timestamp() {
  return new Date().toISOString().replace('T', ' ').replace('Z', '')
}

function log(message: string) {
  const line = `[${timestamp()}] ${message}`
  console.log(line)
  ensureDir(LOG_DIR)
  appendFileSync(resolve(LOG_DIR, 'run-batch.log'), `${line}\n`, 'utf8')
}

function parseCsvCell(raw: string): string {
  let cell = raw.trim()
  if (cell.startsWith('"') && cell.endsWith('"')) {
    cell = cell.slice(1, -1).replace(/""/g, '"')
  }
  return cell.trim()
}

function parseCsvRows(content: string): SeedRow[] {
  const lines = content.split(/\r?\n/).filter((line) => line.trim())
  if (lines.length <= 1) return []

  const rows: SeedRow[] = []
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    const cells: string[] = []

    let current = ''
    let inQuote = false

    for (let j = 0; j < line.length; j++) {
      const ch = line[j]
      if (inQuote) {
        if (ch === '"') {
          if (j + 1 < line.length && line[j + 1] === '"') {
            current += '"'
            j++
          } else {
            inQuote = false
          }
        } else {
          current += ch
        }
      } else {
        if (ch === '"') {
          inQuote = true
        } else if (ch === ',') {
          cells.push(current)
          current = ''
        } else {
          current += ch
        }
      }
    }
    cells.push(current)

    const source = parseCsvCell(cells[0] || '')
    const movieName = parseCsvCell(cells[1] || '')
    const searchQuery = parseCsvCell(cells[2] || '')
    if (!movieName || !searchQuery) continue
    rows.push({ source, movieName, searchQuery })
  }
  return rows
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
}

function writeBatchCsv(batchIndex: number, rows: BatchRow[]) {
  const headers = [
    'batchIndex',
    'movieName',
    'searchQuery',
    'searchUrl',
    'resultCount',
    'panLinkCount',
    'topTitles',
    'topUrls',
    'panLinks',
    'error'
  ]
  const lines = [headers.join(',')]
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.batchIndex),
        csvCell(row.movieName),
        csvCell(row.searchQuery),
        csvCell(row.searchUrl),
        csvCell(row.resultCount),
        csvCell(row.panLinkCount),
        csvCell(row.topTitles.join(' | ')),
        csvCell(row.topUrls.join(' | ')),
        csvCell(row.panLinks.join(' | ')),
        csvCell(row.error)
      ].join(',')
    )
  }

  const filePath = resolve(OUTPUT_DIR, `batch-${String(batchIndex).padStart(3, '0')}.csv`)
  writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8')
  return filePath
}

function appendFinalCsv(rows: BatchRow[]) {
  const filePath = resolve(OUTPUT_DIR, 'pan-search-batch-results.csv')
  const headers = [
    'batchIndex',
    'movieName',
    'searchQuery',
    'searchUrl',
    'resultCount',
    'panLinkCount',
    'topTitles',
    'topUrls',
    'panLinks',
    'error'
  ]
  const lines: string[] = []
  if (!existsSync(filePath) || readFileSync(filePath, 'utf8').trim().length === 0) {
    lines.push(headers.join(','))
  }
  for (const row of rows) {
    lines.push(
      [
        csvCell(row.batchIndex),
        csvCell(row.movieName),
        csvCell(row.searchQuery),
        csvCell(row.searchUrl),
        csvCell(row.resultCount),
        csvCell(row.panLinkCount),
        csvCell(row.topTitles.join(' | ')),
        csvCell(row.topUrls.join(' | ')),
        csvCell(row.panLinks.join(' | ')),
        csvCell(row.error)
      ].join(',')
    )
  }
  appendFileSync(filePath, `${lines.join('\n')}\n`, 'utf8')
  return filePath
}

async function fetchJson(url: string): Promise<any> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function buildSearchUrl(searchQuery: string) {
  const url = new URL(serpApiEndpoint)
  url.searchParams.set('engine', serpApiEngine)
  url.searchParams.set('q', searchQuery)
  url.searchParams.set('num', String(maxResults))
  url.searchParams.set('hl', process.env.SERPAPI_LANGUAGE?.trim() || 'zh-CN')
  url.searchParams.set('gl', process.env.SERPAPI_COUNTRY?.trim() || 'cn')
  url.searchParams.set('api_key', serpApiKey || '')
  return url.toString()
}

function isCleanTopUrl(url: string): boolean {
  if (!url) return false
  if (isPanShareUrl(url)) return true

  const badPatterns = [
    /alipan\.com\/s\/k\b/i,
    /pan\.quark\.cn\/?$/i,
    /alipan\.com\/?$/i,
    /aliyundrive\.com\/?$/i,
    /pan\.baidu\.com\/?$/i,
    /123pan\.com\/?$/i,
    /115\.com\/?$/i,
    /\/s\/[a-z0-9_-]{0,5}$/i,
    /zhihu\.com/i,
    /zhuanlan/i,
    /linux\.do/i,
    /t\.me/i,
    /baidu\.com\/search/i,
    /google\.com/i,
    /youtube\.com/i,
    /wikipedia/i
  ]

  return !badPatterns.some((p) => p.test(url))
}

function normalizePanUrl(raw: string): string | null {
  const cleaned = raw.trim().replace(/[.,!?;:]+$/g, '')
  try {
    const u = new URL(cleaned)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    u.hash = ''
    return u.toString()
  } catch {
    return null
  }
}

function isPanShareUrl(url: string): boolean {
  return [
    /^https?:\/\/(?:www\.)?(?:aliyundrive|alipan)\.com\/s\/[a-z0-9_-]{6,}/i,
    /^https?:\/\/pan\.quark\.cn\/s\/[a-z0-9_-]{6,}/i,
    /^https?:\/\/pan\.baidu\.com\/s\/[a-z0-9?=&_-]{6,}/i,
    /^https?:\/\/pan\.xunlei\.com\/s\/[a-z0-9_-]{6,}/i,
    /^https?:\/\/115\.com\/s\/[a-z0-9_-]{6,}/i,
    /^https?:\/\/(?:www\.)?123pan\.com\/s\/[a-z0-9_-]{6,}/i
  ].some((pattern) => pattern.test(url))
}

function extractPanLinksFromResults(results: SearchResult[]): ExtractedPanLink[] {
  const seen = new Set<string>()
  const links: ExtractedPanLink[] = []

  for (const r of results) {
    const direct = normalizePanUrl(r.url)
    if (direct && isPanShareUrl(direct) && !seen.has(direct)) {
      seen.add(direct)
      links.push({ url: direct, source: 'search_url', searchTitle: r.title })
    }

    const text = `${r.title}\n${r.snippet}`
    for (const match of text.matchAll(/https?:\/\/[^\s<>'"，。；、)）]+/gi)) {
      const candidate = normalizePanUrl(match[0])
      if (!candidate || seen.has(candidate)) continue
      if (!isPanShareUrl(candidate)) continue
      seen.add(candidate)
      links.push({ url: candidate, source: 'search_text', searchTitle: r.title })
    }
  }

  return links
}

async function searchByQuery(searchQuery: string): Promise<{ searchUrl: string; results: SearchResult[] }> {
  if (!serpApiKey) fail('未配置 SERPAPI_KEY，请先设置 SerpAPI Key')

  const url = buildSearchUrl(searchQuery)
  const payload = await fetchJson(url)

  if (payload.error) throw new Error(`SerpAPI 请求失败：${payload.error}`)

  const results: SearchResult[] = Array.isArray(payload.organic_results)
    ? payload.organic_results
      .map((item: any) => ({
        title: typeof item?.title === 'string' ? item.title.trim() : '',
        url: typeof item?.link === 'string' ? item.link.trim() : '',
        snippet: typeof item?.snippet === 'string' ? item.snippet.trim() : ''
      }))
      .filter((item: SearchResult) => item.title && item.url)
    : []

  return { searchUrl: url.replace(serpApiKey, '[REDACTED]'), results }
}

async function runBatch(batchIndex: number, seeds: SeedRow[]) {
  log(`开始执行第 ${batchIndex} 批，共 ${seeds.length} 条`)
  const batchRows: BatchRow[] = []

  for (const seed of seeds) {
    try {
      const { searchUrl, results } = await searchByQuery(seed.searchQuery)
      const panLinks = extractPanLinksFromResults(results)
      batchRows.push({
        batchIndex,
        movieName: seed.movieName,
        searchQuery: seed.searchQuery,
        searchUrl,
        resultCount: results.length,
        panLinkCount: panLinks.length,
        topTitles: results.slice(0, 3).map((r) => r.title),
        topUrls: results.slice(0, 10).map((r) => r.url).filter(isCleanTopUrl).slice(0, 3),
        panLinks: panLinks.slice(0, 10).map((p) => p.url),
        error: null
      })
      log(`查询成功: ${seed.movieName} -> 结果 ${results.length}, 网盘链接 ${panLinks.length}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      batchRows.push({
        batchIndex,
        movieName: seed.movieName,
        searchQuery: seed.searchQuery,
        searchUrl: '',
        resultCount: 0,
        panLinkCount: 0,
        topTitles: [],
        topUrls: [],
        panLinks: [],
        error: message
      })
      log(`查询失败: ${seed.movieName} -> ${message}`)
    }
  }

  const batchCsvPath = writeBatchCsv(batchIndex, batchRows)
  const finalCsvPath = appendFinalCsv(batchRows)
  log(`第 ${batchIndex} 批完成，批次结果: ${batchCsvPath}`)
  log(`第 ${batchIndex} 批完成，汇总追加: ${finalCsvPath}`)

  return { batchCsvPath, finalCsvPath, batchRows }
}

async function main() {
  ensureDir(OUTPUT_DIR)
  ensureDir(LOG_DIR)

  if (!existsSync(INPUT_CSV)) fail(`找不到输入 CSV: ${INPUT_CSV}`)

  log(`读取输入 CSV: ${INPUT_CSV}`)
  const content = readFileSync(INPUT_CSV, 'utf8')
  const seeds = parseCsvRows(content)
  log(`解析到 ${seeds.length} 条种子数据`)

  if (!seeds.length) fail('输入 CSV 无有效种子数据')

  const finalCsvPath = resolve(OUTPUT_DIR, 'pan-search-batch-results.csv')
  if (existsSync(finalCsvPath)) {
    writeFileSync(finalCsvPath, '', 'utf8')
    log('已清空历史汇总结果文件')
  }

  let totalProcessed = 0
  let totalFailed = 0

  for (let start = 0; start < seeds.length; start += BATCH_SIZE) {
    const batchIndex = Math.floor(start / BATCH_SIZE) + 1
    const batch = seeds.slice(start, start + BATCH_SIZE)
    const { batchRows } = await runBatch(batchIndex, batch)

    totalProcessed += batchRows.length
    totalFailed += batchRows.filter((r) => r.error).length
    log(`当前进度: ${totalProcessed}/${seeds.length}, 失败: ${totalFailed}`)
  }

  log(`全部完成: 总处理 ${totalProcessed}, 失败 ${totalFailed}`)
  console.log(JSON.stringify({
    inputCsv: INPUT_CSV,
    outputDir: OUTPUT_DIR,
    logDir: LOG_DIR,
    totalProcessed,
    totalFailed
  }, null, 2))
}

void main()
