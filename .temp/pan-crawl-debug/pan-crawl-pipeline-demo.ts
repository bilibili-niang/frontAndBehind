/**
 * 网盘爬取全链路 demo（升级版，参考但不依赖后端源码）
 *
 * 管线：uapi 聚合搜索 → 双线提链（页面 HTML cheerio 解析 + 搜索 snippet）
 *      → 去重 → 验活（夸克/阿里走平台公开接口，百度等走分享页 HTML 文案判定，全部零成本）
 *      → title 决策（realTitle 须与 TMDB 官方标题一致才采信，防同名偏移）
 *      → TMDB 富化 → 写入 share 表（远程 DB，urlHash 去重）
 *
 * 运行：cd backend && npx tsx ../.temp/pan-crawl-pipeline-demo.ts
 * 写库目标：.env.development 指向的远程 DB；sourceType='crawl'，taskId 带 DEMO_ 前缀便于清理
 */
import path from 'node:path'
import { createHash } from 'node:crypto'
import https from 'node:https'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
const cheerio = backendRequire('cheerio') as typeof import('cheerio')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

const KEYWORD = process.argv[2] || '女子监狱'
/** 写库 taskId 前缀，清理时 WHERE taskId LIKE 'DEMO%' */
const DEMO_TASK_ID = 'DEMO_' + Date.now().toString(36)

/* ============ DB 连接（读配置 + 写 share 表共用） ============ */
let dbConn: any = null
async function getDb() {
  if (dbConn) return dbConn
  dbConn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  return dbConn
}

async function loadUapiConfig() {
  const db = await getDb()
  const [r] = await db.query(
    `SELECT configValue FROM cron_config WHERE configKey='pan_crawl_search_providers' LIMIT 1`
  ) as any[]
  const providers = JSON.parse(r[0]?.configValue || '[]')
  const uapi = providers.find((p: any) => p.type === 'uapi')
  if (!uapi?.config?.apiKey) throw new Error('DB 中未找到 uapi provider 或 apiKey')
  return {
    apiKey: uapi.config.apiKey as string,
    baseUrl: (uapi.config.baseUrl || 'https://uapis.cn/api/v1/search/aggregate') as string,
    siteFilters: (uapi.config.siteFilters || []) as string[]
  }
}

/** 读 TMDB 配置（cron_config 键 tmdb_config，对齐 TmdbMetaService） */
async function loadTmdbConfig(): Promise<{ accessToken: string; fixedIp?: string }> {
  const db = await getDb()
  const [r] = await db.query(
    `SELECT configValue FROM cron_config WHERE configKey='tmdb_config' LIMIT 1`
  ) as any[]
  const cfg = JSON.parse(r[0]?.configValue || '{}')
  if (!cfg.accessToken) throw new Error('DB 中未配置 tmdb_config.accessToken')
  return cfg
}

/* ============ 第一步：uapi 聚合搜索 ============ */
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
  return list.map((it: any) => ({ title: it.title || '', url: it.url || '', snippet: it.snippet || '' }))
}

/* ============ 第二步：cheerio 页面解析（正文容器定向提取） ============ */
const detectCharset = (contentType: string | null, buf: Uint8Array): string => {
  const fromHeader = contentType?.match(/charset=([\w-]+)/i)?.[1]
  if (fromHeader) return fromHeader.toLowerCase()
  const head = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 2048))
  const fromMeta =
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || head.match(/charset=([\w-]+)/i)?.[1]
  return (fromMeta || 'utf-8').toLowerCase()
}

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml',
  'Accept-Language': 'zh-CN,zh;q=0.8',
  // 与 panLinkChecker 一致：identity 规避 undici 解压失败
  'accept-encoding': 'identity'
}

async function fetchHtml(url: string, timeoutMs = 12000): Promise<{ status: number; finalUrl: string; html: string } | null> {
  try {
    const res = await fetch(url, { headers: FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) })
    const buf = new Uint8Array(await res.arrayBuffer())
    const charset = detectCharset(res.headers.get('content-type'), buf)
    let html: string
    try {
      html = new TextDecoder(charset, { fatal: false }).decode(buf)
    } catch {
      html = new TextDecoder('utf-8', { fatal: false }).decode(buf)
    }
    return { status: res.status, finalUrl: res.url, html }
  } catch {
    return null
  }
}

/** 正文容器选择器优先级：常见 CMS 正文容器 → article → 全页 */
const CONTENT_SELECTORS = [
  '.article-content', '.content', '#content', '.post-content', '.entry-content',
  '.article-body', '.detail', '.main-content', 'article'
]

interface ParsedPage {
  title: string
  /** 正文容器内链接（定向，信噪比高） */
  contentHrefs: string[]
  /** 全页链接（兜底） */
  allHrefs: string[]
  /** 正文可见文本 */
  text: string
}

function parseHtmlWithCheerio(html: string): ParsedPage {
  const $ = cheerio.load(html)
  $('script, style, noscript, template, svg').remove()
  const title = ($('title').text() || '').replace(/\s+/g, ' ').trim()

  const collectHrefs = (scope: any): string[] => {
    const out: string[] = []
    scope.find('a[href]').each((_i: number, el: any) => {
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

  return { title, contentHrefs, allHrefs: collectHrefs($('body')), text: $('body').text().replace(/\s+/g, ' ').slice(0, 8000) }
}

/* ============ 第三步：网盘链接提取（对齐 panLinkExtractor） ============ */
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

const getUrlHash = (url: string) => createHash('sha256').update(url).digest('hex')

interface PanLink {
  url: string
  urlHash: string
  platform: string
  extractCode: string | null
  from: 'search_snippet' | 'page_html' | 'search_url'
  page: string
  searchTitle: string
}

function extractPanLinks(
  pages: Array<{ title: string; url: string; from: 'search_snippet' | 'page_html'; texts: string[] }>
): PanLink[] {
  const seen = new Set<string>()
  const links: PanLink[] = []
  for (const page of pages) {
    for (const text of page.texts) {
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
          urlHash: getUrlHash(normalized),
          platform,
          extractCode: code?.match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null,
          from: page.from,
          page: page.url,
          searchTitle: page.title
        })
      }
    }
  }
  return links
}

/* ============ 第四步：验活（零成本：平台公开接口 / 分享页 HTML 文案） ============ */
const LINK_STATUS = { VALID: 1, INVALID: 2, ERROR: 3 } as const

/** 分享页文案规则（对齐 panLinkChecker RULES） */
const CHECK_RULES: Record<string, { invalid: string[]; valid: string[]; risk: string[] }> = {
  BAIDU: {
    invalid: ['分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '链接不存在', '分享不存在', '内容违规', '涉及侵权', '此链接分享内容因涉嫌违规'],
    valid: ['输入提取码', '百度网盘-分享', '分享文件'],
    risk: ['百度安全验证', '安全验证']
  },
  XUNLEI: {
    invalid: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '分享不存在或已失效'],
    valid: [], risk: []
  },
  PAN_115: { invalid: ['分享不存在', '链接已失效', '分享已取消', '分享已过期'], valid: ['访问码'], risk: [] },
  PAN_123: { invalid: ['分享不存在', '分享已取消', '链接已失效', '分享已过期'], valid: [], risk: [] },
  LANZOU: { invalid: ['文件取消分享了', '文件不存在', '链接错误', 'page is not exist', '页面不存在', '文件已删除'], valid: [], risk: [] }
}

/** HTML 文案判定（对齐 verifyPanLink）：百度/迅雷/115/123/蓝奏 */
async function checkByHtmlRule(url: string, platform: string): Promise<{ linkStatus: number; reason: string } | null> {
  const rule = CHECK_RULES[platform]
  if (!rule) return null
  const res = await fetchHtml(url, 10000)
  if (!res) return { linkStatus: LINK_STATUS.ERROR, reason: '分享页请求失败（网络/超时）' }
  if (res.status === 404) return { linkStatus: LINK_STATUS.INVALID, reason: '分享页 HTTP 404' }
  // 文案判定：risk 优先（风控无法判定）→ invalid → valid
  for (const k of rule.risk) if (res.html.includes(k)) return { linkStatus: LINK_STATUS.ERROR, reason: `风控文案: ${k}` }
  for (const k of rule.invalid) if (res.html.includes(k)) return { linkStatus: LINK_STATUS.INVALID, reason: `失效文案: ${k}` }
  if (rule.valid.length > 0) {
    for (const k of rule.valid) if (res.html.includes(k)) return { linkStatus: LINK_STATUS.VALID, reason: `有效文案: ${k}` }
  }
  // 无规则命中：页面正常返回且非错误页 → 保守 VALID（文案规则只是辅助）
  return { linkStatus: LINK_STATUS.VALID, reason: `分享页可访问（HTTP ${res.status}，无失效文案）` }
}

/** 夸克平台接口验活（对齐 panShareProber quarkProbe 简化版：只判死活+标题，不建树） */
async function checkQuark(url: string, extractCode: string | null): Promise<{ linkStatus: number; reason: string; title: string | null }> {
  const pwdId = url.match(/\/s\/([a-zA-Z0-9_-]{6,})/)?.[1]
  if (!pwdId) return { linkStatus: LINK_STATUS.ERROR, reason: '无法解析 pwd_id', title: null }
  const res = await fetch('https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': FETCH_HEADERS['User-Agent'], referer: 'https://pan.quark.cn/' },
    body: JSON.stringify({ pwd_id: pwdId, passcode: extractCode || '' }),
    signal: AbortSignal.timeout(8000)
  })
  const json: any = await res.json().catch(() => null)
  if (!json) return { linkStatus: LINK_STATUS.ERROR, reason: `夸克接口 HTTP ${res.status}`, title: null }
  const code = Number(json?.code)
  if (code === 0) return { linkStatus: LINK_STATUS.VALID, reason: '夸克接口 stoken 正常', title: json?.data?.title || null }
  if (code === 41008) return { linkStatus: LINK_STATUS.VALID, reason: '分享存在（需提取码）', title: json?.data?.title || null }
  if (code === 41007) return { linkStatus: LINK_STATUS.INVALID, reason: '提取码错误', title: null }
  return { linkStatus: LINK_STATUS.INVALID, reason: `夸克接口: ${json?.message || code}`, title: null }
}

/** 阿里平台接口验活（对齐 aliyunProbe 简化版：匿名分享信息） */
async function checkAliyun(url: string): Promise<{ linkStatus: number; reason: string; title: string | null }> {
  const shareId = decodeURIComponent(url).match(/\/s\/([a-zA-Z0-9]+)/)?.[1]
  if (!shareId) return { linkStatus: LINK_STATUS.ERROR, reason: '无法解析 share_id', title: null }
  const res = await fetch('https://api.alipan.com/adrive/v2/share_link/get_share_by_anonymous', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': FETCH_HEADERS['User-Agent'],
      origin: 'https://www.alipan.com',
      referer: 'https://www.alipan.com/',
      'x-canary': 'client=web,app=share,version=v2.3.1'
    },
    body: JSON.stringify({ share_id: shareId }),
    signal: AbortSignal.timeout(8000)
  })
  const json: any = await res.json().catch(() => null)
  if (json?.code) {
    const invalid = /cancel|not\s*found|not.*exist|invalid.*share|expired|forbid|deleted/i.test(json.code)
    return invalid
      ? { linkStatus: LINK_STATUS.INVALID, reason: `阿里接口: ${json.message || json.code}`, title: null }
      : { linkStatus: LINK_STATUS.ERROR, reason: `阿里接口: ${json.code} ${json.message || ''}`, title: null }
  }
  return { linkStatus: LINK_STATUS.VALID, reason: '阿里接口分享存在', title: json?.share_title || json?.share_name || null }
}

interface CheckResult { linkStatus: number; reason: string; title: string | null }

/** 验活分发：夸克/阿里走平台接口，其余走 HTML 文案；均零成本 */
async function checkPanLink(link: PanLink): Promise<CheckResult> {
  try {
    if (link.platform === 'QUARK') return await checkQuark(link.url, link.extractCode)
    if (link.platform === 'ALIYUN') return await checkAliyun(link.url)
    const ruled = await checkByHtmlRule(link.url, link.platform)
    return ruled ?? { linkStatus: LINK_STATUS.ERROR, reason: '平台未接入验活规则' }
  } catch (e: any) {
    return { linkStatus: LINK_STATUS.ERROR, reason: `验活异常: ${e?.message || e}` }
  }
}

/* ============ 第五步：TMDB 富化（对齐 TmdbMetaService.enrichByTitle） ============ */
function cleanTitle(raw: string): string {
  return raw
    .split('｜')[0]
    .replace(/[[【(（]?\s*(4K|8K|2K|1080[Pp]|720[Pp]|2160[Pp]|60帧|蓝光|高清|超清|中字|双语|特效字幕?|无水印|完整版|全集|网盘)\s*[\]】)）]?/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/**
 * TMDB GET：对齐 TmdbMetaService.tmdbGet —— fixedIp 是 DNS 污染 workaround，
 * 必须用 https.get + servername(SNI)=真域名 + host 头=真域名 直连 IP，
 * 用 fetch 打 https://IP 会因证书/路由失败。
 */
async function tmdbGet(cfg: { accessToken: string; fixedIp?: string }, apiPath: string, params: Record<string, string> = {}): Promise<any> {
  const url = new URL(apiPath, 'https://api.themoviedb.org')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)

  const doRequest = (host: string) =>
    new Promise<any>((resolve, reject) => {
      const req = https.get(
        {
          host,
          path: url.pathname + url.search,
          servername: 'api.themoviedb.org',
          headers: { host: 'api.themoviedb.org', accept: 'application/json', authorization: `Bearer ${cfg.accessToken}` },
          timeout: 15000
        },
        res => {
          let body = ''
          res.on('data', (c: any) => (body += c))
          res.on('end', () => {
            if (res.statusCode && res.statusCode >= 400) return reject(new Error(`TMDB ${res.statusCode}: ${body.slice(0, 200)}`))
            try { resolve(JSON.parse(body)) } catch { reject(new Error(`非 JSON 响应: ${body.slice(0, 200)}`)) }
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('请求超时(15000ms)')))
      req.on('error', reject)
    })

  const first = cfg.fixedIp || 'api.themoviedb.org'
  try {
    return await doRequest(first)
  } catch (e) {
    if (first === 'api.themoviedb.org') throw e
    console.log(`  [TMDB] 固定 IP 失败，回退 DNS: ${(e as Error).message}`)
    return doRequest('api.themoviedb.org')
  }
}

interface TmdbMeta {
  tmdbId: number; mediaType: 'movie' | 'tv'; title: string; originalTitle: string | null
  releaseDate: string | null; year: number | null; posterPath: string | null; backdropPath: string | null
  overview: string; voteAverage: number | null; genres: string[]; notFound?: boolean; retrievedAt: string
}

async function tmdbEnrichByTitle(cfg: { accessToken: string; fixedIp?: string }, rawTitle: string): Promise<TmdbMeta> {
  const title = cleanTitle(rawTitle)
  const notFound: TmdbMeta = {
    tmdbId: 0, mediaType: 'movie', title: rawTitle, originalTitle: null, releaseDate: null,
    year: null, posterPath: null, backdropPath: null, overview: '', voteAverage: null,
    genres: [], notFound: true, retrievedAt: new Date().toISOString()
  }
  if (!title) return notFound
  const [movie, tv] = await Promise.all([
    tmdbGet(cfg, '/3/search/movie', { query: title, language: 'zh-CN', page: '1' }),
    tmdbGet(cfg, '/3/search/tv', { query: title, language: 'zh-CN', page: '1' })
  ])
  const movieTop = movie.results?.[0] ?? null
  const tvTop = tv.results?.[0] ?? null
  const best = movieTop && tvTop
    ? (tvTop.popularity ?? 0) > (movieTop.popularity ?? 0) ? { item: tvTop, type: 'tv' as const } : { item: movieTop, type: 'movie' as const }
    : movieTop ? { item: movieTop, type: 'movie' as const } : tvTop ? { item: tvTop, type: 'tv' as const } : null
  if (!best) return notFound
  const detail = await tmdbGet(cfg, `/3/${best.type}/${best.item.id}`, { language: 'zh-CN' })
  const releaseDate = detail.release_date || detail.first_air_date || null
  return {
    tmdbId: detail.id,
    mediaType: best.type,
    title: detail.title || detail.name || rawTitle,
    originalTitle: detail.original_title || detail.original_name || null,
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    posterPath: detail.poster_path ?? null,
    backdropPath: detail.backdrop_path ?? null,
    overview: detail.overview || '',
    voteAverage: detail.vote_average ?? null,
    genres: (detail.genres || []).map((g: any) => g.name),
    retrievedAt: new Date().toISOString()
  }
}

/* ============ 第六步：title 决策（升级版：TMDB 官方标题交叉验证） ============ */
/**
 * 对齐 decideShareTitle 但修复同名偏移：
 * - realTitle / 树名 / 分享标题 / snippet 标题先 cleanTitle 再与 TMDB 官方标题（中文名/原名）比对，
 *   完全一致才采信该来源；否则一律用搜索关键词兜底。
 * 核心改进：旧逻辑 looseContains 只要"含关键词"就采信 realTitle，
 * 资源内文件名碰巧含片名（合集/打包）时造成 title 偏移大——现在用 TMDB 官方标题做锚点。
 */
function decideTitleV2(input: {
  keyword: string
  tmdb: TmdbMeta | null
  realTitle: string | null
  treeRootNames: string[]
  snippetTitle: string | null
}): { title: string; source: string; reason: string } {
  const { keyword, tmdb, realTitle, treeRootNames, snippetTitle } = input
  if (!tmdb || tmdb.notFound) {
    return { title: keyword, source: 'keyword', reason: 'TMDB 未命中，兜底搜索关键词' }
  }
  const official = [tmdb.title, tmdb.originalTitle].filter(Boolean).map(t => cleanTitle(t!).toLowerCase())
  const matchesOfficial = (v: string | null | undefined): boolean =>
    !!v && official.includes(cleanTitle(v).toLowerCase())

  if (matchesOfficial(realTitle)) return { title: tmdb.title, source: 'real-title', reason: `平台标题与 TMDB 官方标题一致` }
  const treeHit = treeRootNames.find(n => matchesOfficial(n))
  if (treeHit) return { title: tmdb.title, source: 'real-tree', reason: `树名「${treeHit.slice(0, 30)}」与 TMDB 官方标题一致` }
  if (matchesOfficial(snippetTitle)) return { title: tmdb.title, source: 'snippet-title', reason: `搜索标题与 TMDB 官方标题一致` }
  return { title: keyword, source: 'keyword', reason: '各来源标题均与 TMDB 官方标题不符，兜底搜索关键词' }
}

/* ============ 第七步：写库（share 表，urlHash 去重） ============ */
async function persistShare(link: PanLink, check: CheckResult, finalTitle: string, tmdbMeta: TmdbMeta | null, tree: any | null): Promise<{ created: boolean; skipped: string | null }> {
  const db = await getDb()
  const [rows] = await db.query(`SELECT id FROM share WHERE urlHash=? AND deletedAt IS NULL LIMIT 1`, [link.urlHash]) as any[]
  if (rows.length) return { created: false, skipped: '已存在（urlHash 去重）' }

  // 默认分类：取第一个分类，无则创建「爬取资源」
  let [cats] = await db.query(`SELECT id FROM shareCategory WHERE deletedAt IS NULL ORDER BY \`order\` ASC LIMIT 1`) as any[]
  if (!cats.length) {
    const [r] = await db.query(
      `INSERT INTO shareCategory (id, name, slug, icon, \`order\`, description, createdAt, updatedAt)
       VALUES (REPLACE(UUID(),'-',''), '爬取资源', 'crawl-demo', '', 0, 'demo 链路自动创建', NOW(), NOW())`
    ) as any[]
    const [back] = await db.query(`SELECT id FROM shareCategory WHERE slug='crawl-demo' LIMIT 1`) as any[]
    cats = back.length ? back : [{ id: r?.insertId }]
  }
  const categoryId = cats[0].id

  const payload: Record<string, any> = {
    userId: 'system',
    title: finalTitle.slice(0, 200),
    url: link.url,
    urlHash: link.urlHash,
    extractCode: link.extractCode,
    platform: link.platform,
    categoryId,
    status: 0, // 上架
    linkStatus: check.linkStatus,
    linkCheckedAt: new Date(),
    linkCheckReason: check.reason.slice(0, 255),
    sourceType: 'crawl',
    taskId: DEMO_TASK_ID,
    searchQuery: KEYWORD,
    source: link.from,
    createdAt: new Date(),
    updatedAt: new Date()
  }
  if (tree) payload.fileTree = JSON.stringify(tree)
  if (tmdbMeta) payload.tmdbMeta = JSON.stringify(tmdbMeta)

  const cols = Object.keys(payload)
  const placeholders = cols.map(() => '?').join(',')
  try {
    await db.query(
      `INSERT INTO share (${cols.map(c => `\`${c}\``).join(',')}) VALUES (${placeholders})`,
      cols.map(c => payload[c])
    )
    return { created: true, skipped: null }
  } catch (e: any) {
    if (e?.code === 'ER_DUP_ENTRY') return { created: false, skipped: '已存在（唯一索引并发）' }
    throw e
  }
}

/* ============ 主流程 ============ */
async function main() {
  console.log(`=== 网盘爬取全链路 demo（关键字「${KEYWORD}」 taskId=${DEMO_TASK_ID}） ===\n`)

  // 1. 配置
  const cfg = await loadUapiConfig()
  console.log(`[1] uapi 配置读取成功（siteFilters=${cfg.siteFilters.length}）`)
  let tmdbCfg: { accessToken: string; fixedIp?: string } | null = null
  try {
    tmdbCfg = await loadTmdbConfig()
    console.log(`[1] TMDB 配置读取成功`)
  } catch (e: any) {
    console.log(`[1] TMDB 配置缺失（${e.message}），title 决策退化为关键词兜底，跳过富化`)
  }

  // 2. 搜索
  const queries = cfg.siteFilters.length > 0 ? cfg.siteFilters.map(d => `${KEYWORD} site:${d}`) : [KEYWORD]
  const seenUrl = new Set<string>()
  let hits: SearchHit[] = []
  for (const q of queries) {
    try {
      const list = await uapiSearch(cfg, q)
      console.log(`[2] 搜索「${q}」→ ${list.length} 条`)
      for (const h of list) if (h.url && !seenUrl.has(h.url)) { seenUrl.add(h.url); hits.push(h) }
    } catch (e: any) {
      console.log(`[2] 搜索「${q}」失败: ${e?.message || e}`)
    }
  }
  console.log(`[2] 去重后 ${hits.length} 页`)
  if (hits.length === 0) return

  // 3. 双线提链
  const junk = /gov\.cn|edu\.cn|news\.|weibo\.com|bilibili\.com|zhihu\.com|baijiahao|163\.com|sohu\.com|qq\.com/i
  const candidates = hits.filter(h => /^https?:\/\//.test(h.url) && !junk.test(h.url)).slice(0, 8)
  console.log(`\n[3] 页面探索线：fetch + cheerio 解析 ${candidates.length} 页（串行）`)
  const pageInputs: Array<{ title: string; url: string; from: 'search_snippet' | 'page_html'; texts: string[] }> = []
  for (const h of candidates) {
    const res = await fetchHtml(h.url)
    if (!res || res.status !== 200) {
      console.log(`  [跳过] HTTP ${res?.status ?? 'ERR'}: ${h.url}`)
      continue
    }
    const parsed = parseHtmlWithCheerio(res.html)
    console.log(`  [解析] size≈${(res.html.length / 1024).toFixed(0)}KB 全页${parsed.allHrefs.length}/正文${parsed.contentHrefs.length} 链接: ${h.url}`)
    pageInputs.push({
      title: parsed.title || h.title,
      url: h.url,
      from: 'page_html',
      // 正文容器链接优先，全页链接兜底；正文文本参与提码线索
      texts: [
        parsed.contentHrefs.filter(x => /^https?:\/\//i.test(x)).join(' '),
        `${parsed.allHrefs.filter(x => /^https?:\/\//i.test(x)).join(' ')} ${parsed.text}`
      ]
    })
  }
  // snippet 线
  for (const h of hits) {
    pageInputs.push({ title: h.title, url: h.url, from: 'search_snippet', texts: [h.url, `${h.title} ${h.snippet}`] })
  }
  const links = extractPanLinks(pageInputs)
  console.log(`[3] 提链完成：${links.length} 条（${links.filter(l => l.from === 'page_html').length} 页面 / ${links.filter(l => l.from === 'search_snippet').length} 快照）`)
  if (links.length === 0) return

  // 4. 验活
  console.log(`\n[4] 验活（夸克/阿里平台接口，其余 HTML 文案，全部零成本）`)
  const alive: Array<{ link: PanLink; check: CheckResult }> = []
  for (const link of links) {
    const check = await checkPanLink(link)
    const tag = check.linkStatus === 1 ? 'VALID' : check.linkStatus === 2 ? 'INVALID' : 'ERROR'
    console.log(`  [${tag}] [${link.platform}] ${link.url}（${check.reason}）`)
    // INVALID 丢弃；snippet 来源的 ERROR（无法判定）也不入库防污染
    if (check.linkStatus === 1 || (check.linkStatus === 3 && link.from === 'page_html')) {
      alive.push({ link, check })
    }
  }
  console.log(`[4] 验活通过 ${alive.length}/${links.length} 条`)
  if (alive.length === 0) return

  // 5. title 决策 + TMDB 富化 + 写库
  console.log(`\n[5] 入库（title 决策 → TMDB 富化 → 写 share 表）`)
  for (const { link, check } of alive) {
    // TMDB 富化（以关键词为主标题查询；TMDB 标题同时服务 title 决策）
    let tmdb: TmdbMeta | null = null
    if (tmdbCfg) {
      try {
        tmdb = await tmdbEnrichByTitle(tmdbCfg, KEYWORD)
      } catch (e: any) {
        console.log(`  [TMDB失败] ${e?.message || e}`)
      }
    }
    const decision = decideTitleV2({
      keyword: KEYWORD,
      tmdb,
      realTitle: check.title,
      treeRootNames: [],
      snippetTitle: link.searchTitle
    })
    const { created, skipped } = await persistShare(link, check, decision.title, tmdb, null)
    console.log(`  ${created ? '✅写入' : `⏭ ${skipped}`} [${link.platform}] ${link.url}`)
    console.log(`     title=${decision.title}（${decision.source}: ${decision.reason}）`)
    if (tmdb && !tmdb.notFound) {
      console.log(`     tmdb=${tmdb.mediaType}/${tmdb.tmdbId} ${tmdb.title}(${tmdb.year}) 评分${tmdb.voteAverage ?? '-'} 海报${tmdb.posterPath ? '有' : '无'}`)
    }
  }

  console.log(`\n=== 完成。demo 数据保留在库中（taskId 前缀 DEMO_ 仅作来源标记，可按需查询） ===`)
}

void main().catch(async e => {
  console.error('执行失败:', e?.message || e)
  if (dbConn) await dbConn.end().catch(() => {})
  process.exit(1)
})
