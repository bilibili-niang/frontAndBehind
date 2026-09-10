/**
 * 链路测试：uapi 聚合搜索（第一步：接口拿含关键字的网站 URL）
 *         → 本地代码解析网页 HTML（参考 htmlPageParser + panLinkExtractor）
 *         → 提取网盘分享链接
 *
 * 测试关键字：女子监狱
 * 运行：cd backend && npx tsx ../../.temp/html-parse-pan-link-test.ts
 * 独立脚本：不 import 后端源码，全部逻辑内联；只读 DB，不写任何业务表
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
// cheerio 已安装到 backend workspace 根（pnpm add -w cheerio）
const cheerio = backendRequire('cheerio') as typeof import('cheerio')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

const KEYWORD = '女子监狱'

/* ============ 第一步：从 cron_config 读取 uapi 配置 ============ */
async function loadUapiConfig() {
  const c = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [r] = await c.query(
    `SELECT configValue FROM cron_config WHERE configKey='pan_crawl_search_providers' LIMIT 1`
  ) as any[]
  await c.end()
  const providers = JSON.parse(r[0]?.configValue || '[]')
  const uapi = providers.find((p: any) => p.type === 'uapi')
  if (!uapi?.config?.apiKey) throw new Error('DB 中未找到 uapi provider 或 apiKey')
  return {
    apiKey: uapi.config.apiKey as string,
    baseUrl: (uapi.config.baseUrl || 'https://uapis.cn/api/v1/search/aggregate') as string,
    siteFilters: (uapi.config.siteFilters || []) as string[]
  }
}

/* ============ 第二步：uapi 聚合搜索接口拿网站 URL ============ */
interface SearchHit { title: string; url: string; snippet: string }

async function uapiSearch(cfg: { apiKey: string; baseUrl: string }, query: string): Promise<SearchHit[]> {
  const res = await fetch(cfg.baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({ query, limit: 10, page: 1 }),
    signal: AbortSignal.timeout(20000)
  })
  if (!res.ok) throw new Error(`uapi HTTP ${res.status}`)
  const json = await res.json() as any
  if (json.code && json.code !== 'SUCCESS') throw new Error(`uapi 错误: ${json.code} ${json.message}`)
  const list = json.data?.results ?? json.results ?? []
  return list.map((it: any) => ({
    title: it.title || '',
    url: it.url || '',
    snippet: it.snippet || ''
  }))
}

/* ============ 第三步：本地代码解析网页 HTML（cheerio 版，替代正则剥离） ============ */
const detectCharset = (contentType: string | null, buf: Uint8Array): string => {
  const fromHeader = contentType?.match(/charset=([\w-]+)/i)?.[1]
  if (fromHeader) return fromHeader.toLowerCase()
  const head = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 2048))
  const fromMeta =
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || head.match(/charset=([\w-]+)/i)?.[1]
  return (fromMeta || 'utf-8').toLowerCase()
}

/** cheerio 解析：DOM 天然剥离 script/style 文本，无需 stripNoise 正则 */
function parseHtmlWithCheerio(html: string): { title: string; hrefs: string[]; text: string } {
  const $ = cheerio.load(html)
  // 剥噪音：script/style/noscript/template 的内容不参与文本与链接统计
  $('script, style, noscript, template, svg').remove()
  const hrefs: string[] = []
  $('a[href]').each((_i, el) => {
    const href = $(el).attr('href')
    if (href) hrefs.push(href)
  })
  const title = ($('title').text() || '').replace(/\s+/g, ' ').trim()
  const text = $('body').text().replace(/\s+/g, ' ').slice(0, 8000)
  return { title, hrefs, text }
}

async function fetchAndParseHtml(pageUrl: string): Promise<{ title: string; snippet: string } | null> {
  try {
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.8',
        // 与 panLinkChecker 一致：identity 规避 undici 解压失败
        'accept-encoding': 'identity'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000)
    })
    if (!res.ok) {
      console.log(`  [跳过] HTTP ${res.status}: ${pageUrl}`)
      return null
    }
    const buf = new Uint8Array(await res.arrayBuffer())
    const charset = detectCharset(res.headers.get('content-type'), buf)
    let html: string
    try {
      html = new TextDecoder(charset, { fatal: false }).decode(buf)
    } catch {
      html = new TextDecoder('utf-8', { fatal: false }).decode(buf)
    }
    const { title, hrefs, text } = parseHtmlWithCheerio(html)
    console.log(`  [解析/cheerio] charset=${charset} size=${(buf.length / 1024).toFixed(0)}KB hrefs=${hrefs.length}: ${pageUrl}`)
    // href 集合 + 可见文本拼 snippet，交给提链正则
    return {
      title: title || pageUrl,
      snippet: `${hrefs.filter(h => /^https?:\/\//i.test(h)).join(' ')} ${text}`
    }
  } catch (e: any) {
    console.log(`  [异常] ${pageUrl} -> ${e?.message || e}`)
    return null
  }
}

/* ============ 第四步：网盘链接提取（参考 panLinkExtractor） ============ */
const PAN_SHARE_PATTERNS: Record<string, RegExp> = {
  ALIYUN: /^https?:\/\/(?:www\.)?(?:aliyundrive|alipan)\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  QUARK: /^https?:\/\/pan\.quark\.cn\/s\/[a-zA-Z0-9_-]{6,}/,
  BAIDU: /^https?:\/\/pan\.baidu\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  XUNLEI: /^https?:\/\/pan\.xunlei\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  PAN_115: /^https?:\/\/(?:www\.)?(?:u\.)?115\.com\/(?:s|file)\/[a-zA-Z0-9_-]{6,}/,
  PAN_123: /^https?:\/\/(?:www\.)?123pan\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  LANZOU: /^https?:\/\/lanzou[a-z]*\.com\/[a-zA-Z0-9_-]{6,}/
}

const getPlatform = (url: string): string | null =>
  Object.entries(PAN_SHARE_PATTERNS).find(([, re]) => re.test(url))?.[0] ?? null

const stripMarkdownUrlTail = (v: string): string => {
  const idx = v.indexOf('](')
  return idx >= 0 ? v.slice(0, idx) : v
}

const NESTED_PAN_URL =
  /^https?:\/\/[^/]+\/(?:https?:\/\/)?((?:u\.)?115\.com|pan\.quark\.cn|(?:www\.)?alipan\.com|(?:www\.)?aliyundrive\.com|pan\.baidu\.com|pan\.xunlei\.com|(?:www\.)?123pan\.com|lanzou[a-z]*\.com)(\/[^\s<>"']*)/i

const unwrapNested = (v: string): string => {
  const m = v.trim().match(NESTED_PAN_URL)
  return m ? `https://${m[1]}${m[2]}` : v
}

const extractCodeFromUrl = (v: string): string | null => {
  try {
    const u = new URL(v.trim())
    for (const k of ['pwd', 'p', 'password', 'code']) {
      const val = u.searchParams.get(k)
      if (val?.trim()) return val.trim()
    }
    return null
  } catch { return null }
}

const normalizePanUrl = (v: string): string | null => {
  try {
    const u = new URL(v.trim().replace(/[),.;!?]+$/g, ''))
    if (!['http:', 'https:'].includes(u.protocol)) return null
    u.protocol = 'https:'
    u.hash = ''
    for (const k of [...u.searchParams.keys()]) u.searchParams.delete(k)
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '')
    return u.toString()
  } catch { return null }
}

interface PanLink { url: string; platform: string; extractCode: string | null; from: string; page: string }

interface PageLike { title: string; url: string; snippet: string; from: 'search_snippet' | 'page_html' }

function extractPanLinks(pages: PageLike[]): PanLink[] {
  const seen = new Set<string>()
  const links: PanLink[] = []
  for (const page of pages) {
    const texts = [page.url, `${page.title} ${page.snippet}`]
    for (const text of texts) {
      const matcher = /https?:\/\/[^\s<>"']+/gi
      let m: RegExpExecArray | null
      while ((m = matcher.exec(text))) {
        const raw = m[0]
        const code = extractCodeFromUrl(raw)
        const normalized = normalizePanUrl(unwrapNested(stripMarkdownUrlTail(raw)))
        if (!normalized || seen.has(normalized)) continue
        const platform = getPlatform(normalized)
        if (!platform) continue
        seen.add(normalized)
        links.push({
          url: normalized,
          platform,
          extractCode: code?.match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null,
          from: text === page.url ? 'search_url' : page.from,
          page: page.url
        })
      }
    }
  }
  return links
}

/* ============ 主流程 ============ */
async function main() {
  console.log(`=== 链路测试：关键字「${KEYWORD}」 ===\n`)

  // 1. 读配置
  const cfg = await loadUapiConfig()
  console.log(`[1] uapi 配置读取成功（siteFilters=${cfg.siteFilters.length} 个站内域名）\n`)

  // 2. 聚合搜索：站内模式则逐站 site: 搜索，否则普通搜索
  const queries = cfg.siteFilters.length > 0
    ? cfg.siteFilters.map(d => `${KEYWORD} site:${d}`)
    : [KEYWORD]
  const seen = new Set<string>()
  let hits: SearchHit[] = []
  for (const q of queries) {
    try {
      const list = await uapiSearch(cfg, q)
      console.log(`[2] 搜索「${q}」→ ${list.length} 条结果`)
      for (const h of list) {
        if (h.url && !seen.has(h.url)) { seen.add(h.url); hits.push(h) }
      }
    } catch (e: any) {
      console.log(`[2] 搜索「${q}」失败: ${e?.message || e}`)
    }
  }
  console.log(`[2] 去重后共 ${hits.length} 个页面\n`)
  hits.slice(0, 20).forEach((h, i) => console.log(`  ${i + 1}. ${h.title.slice(0, 40)}\n     ${h.url}`))
  if (hits.length === 0) return

  // 3. 本地代码解析 HTML（串行，避免压站）
  console.log(`\n[3] 开始逐页 fetch + HTML 解析（最多 8 页，串行）`)
  const parsedPages: PageLike[] = []
  // 网盘直链直接当文本线索；垃圾域名跳过
  const junk = /gov\.cn|edu\.cn|news\.|weibo\.com|bilibili\.com|zhihu\.com|baijiahao|163\.com|sohu\.com|qq\.com/i
  const candidates = hits.filter(h => /^https?:\/\//.test(h.url) && !junk.test(h.url)).slice(0, 8)
  for (const h of candidates) {
    const parsed = await fetchAndParseHtml(h.url)
    if (parsed) parsedPages.push({ title: parsed.title, url: h.url, snippet: parsed.snippet, from: 'page_html' })
  }
  console.log(`[3] 解析成功 ${parsedPages.length}/${candidates.length} 页`)

  // 4. 提链（搜索结果 snippet 也参与，与 PanCrawlService 一致；来源标记区分快照/真实页面）
  const allPages: PageLike[] = [
    ...hits.map(h => ({ title: h.title, url: h.url, snippet: h.snippet, from: 'search_snippet' as const })),
    ...parsedPages
  ]
  const links = extractPanLinks(allPages)

  console.log(`\n=== 结果：共提取到 ${links.length} 条网盘链接 ===`)
  for (const l of links) {
    console.log(`  [${l.platform}] ${l.url}${l.extractCode ? `（提取码: ${l.extractCode}）` : ''}\n      来源: ${l.from} ← ${l.page.slice(0, 80)}`)
  }
}

void main().catch(e => { console.error('执行失败:', e); process.exit(1) })
