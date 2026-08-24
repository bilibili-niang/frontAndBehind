import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { detectPlatform, type SharePlatform } from '@/config/shareEnums'

interface Thread {
  title: string
  url: string
}

interface PanLink {
  platform: SharePlatform
  url: string
  extractCode: string | null
}

const timeoutMs = 10_000
const keyword = process.argv.slice(2).join(' ').trim() || '阿里云盘'
const maxThreads = Number(process.env.TIEBA_MAX_THREADS || 20)
const tiebaBaseUrl = 'https://tieba.baidu.com'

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
  try {
    const url = new URL(rawUrl, tiebaBaseUrl)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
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

function extractPanLinks(text: string): PanLink[] {
  const candidates = text.match(/https?:\/\/[^\s<>'"，。；、)）]+/gi) || []
  const seen = new Set<string>()
  const links: PanLink[] = []

  for (const candidate of candidates) {
    const url = normalizeUrl(candidate.replace(/[.,!?;:]+$/g, ''))
    if (!url || !isPanShareUrl(url) || seen.has(url)) continue
    seen.add(url)
    links.push({
      platform: detectPlatform(url),
      url,
      extractCode: extractCode(text)
    })
  }

  return links
}

async function fetchHtml(url: string): Promise<{ status: number; html: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'user-agent': 'Mozilla/5.0 (compatible; PanSearchDemo/1.0)'
      }
    })
    return { status: response.status, html: await response.text() }
  } finally {
    clearTimeout(timer)
  }
}

function parseThreads(html: string): Thread[] {
  const threads: Thread[] = []
  const seen = new Set<string>()
  const pattern = /<a[^>]+href=["']([^"']*(?:\/p\/|thread)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi

  for (const match of html.matchAll(pattern)) {
    const url = normalizeUrl(match[1])
    if (!url || !/tieba\.baidu\.com/i.test(url) || seen.has(url)) continue
    const title = decodeHtml(match[2])
    if (!title || title.length < 2) continue
    seen.add(url)
    threads.push({ title, url })
    if (threads.length >= maxThreads) break
  }

  return threads
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
}

function writeCsv(rows: Array<Record<string, unknown>>): string {
  const headers = ['keyword', 'threadTitle', 'threadUrl', 'threadStatus', 'platform', 'panUrl', 'extractCode', 'error']
  const lines = [headers.join(',')]
  for (const row of rows) lines.push(headers.map((header) => csvCell(row[header])).join(','))
  const filePath = resolve(process.cwd(), 'pan-search-results.csv')
  writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8')
  return filePath
}

async function main() {
  const searchUrl = new URL('/f', tiebaBaseUrl)
  searchUrl.searchParams.set('kw', keyword)

  try {
    const searchPage = await fetchHtml(searchUrl.toString())
    const threads = parseThreads(searchPage.html)
    const rows: Array<Record<string, unknown>> = []

    for (const thread of threads) {
      try {
        const page = await fetchHtml(thread.url)
        const text = decodeHtml(page.html)
        const links = extractPanLinks(text)
        if (links.length === 0) {
          rows.push({ keyword, threadTitle: thread.title, threadUrl: thread.url, threadStatus: page.status, platform: null, panUrl: null, extractCode: null, error: '未发现具体网盘分享链接' })
          continue
        }
        for (const link of links) {
          rows.push({ keyword, threadTitle: thread.title, threadUrl: thread.url, threadStatus: page.status, platform: link.platform, panUrl: link.url, extractCode: link.extractCode, error: null })
        }
      } catch (error) {
        rows.push({ keyword, threadTitle: thread.title, threadUrl: thread.url, threadStatus: null, platform: null, panUrl: null, extractCode: null, error: error instanceof Error ? error.message : String(error) })
      }
    }

    const csvPath = writeCsv(rows)
    console.log(JSON.stringify({ keyword, searchUrl: searchUrl.toString(), searchStatus: searchPage.status, threadCount: threads.length, panLinkCount: rows.filter((row) => row.panUrl).length, csvPath, rows }, null, 2))
  } catch (error) {
    fail(`贴吧搜索失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

void main()
