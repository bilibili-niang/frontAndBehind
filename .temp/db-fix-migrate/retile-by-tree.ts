/**
 * retile-by-tree —— 用文件树真实文件名重判 share.title + tmdbMeta
 *
 * 背景：老管线 title 抄资源站 snippet（SEO 污染），tmdbMeta 按搜索词富化（词错全错）。
 * 方案（2026-09-04 与用户确认）：
 *   - 只处理有 fileTree 的记录；无树不动
 *   - L1 文件名含 IMDb ID（tt\d{7,8}）→ TMDB /find 直查，终判
 *   - L2 清洗树名 + 年份 → TMDB search（movie + tv 各 top5；带年无果则裸搜重试）
 *   - L3 相似度：bigram Dice（清洗树名 vs [zh标题/原名/别名池]）取最大
 *       ≥0.75 采信（--apply 才落库） / 0.5~0.75 进复核报告 / <0.5 unmatched
 *   - 灰度带与全部结果写 .temp/retile-report.md
 *   - 直接 UPDATE title/tmdbMeta，不备份旧值（用户确认）
 *
 * 自包含：mysql2 直连（同 .temp/backfill-share-tree.ts 模式），
 *         TMDB 凭据查 cron_config 表 tmdb_config 键（单一数据源），不 import app 源码。
 *
 * 用法：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/retile-by-tree.ts          # dry-run（默认，只出报告）
 *   npx tsx ../../../.temp/retile-by-tree.ts --apply  # 按同套判定落库
 */
import path from 'node:path'
import fs from 'node:fs'
import https from 'node:https'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const APPLY = process.argv.includes('--apply')
/** 只处理指定 id（人工复核后强制执行灰度带） */
const ONLY_IDS = (process.argv.find(a => a.startsWith('--only-ids=')) || '').slice('--only-ids='.length).split(',').filter(Boolean)
/** 配合 --only-ids：review 灰度带也直接采信落库（人工已确认） */
const ADOPT_REVIEW = process.argv.includes('--adopt-review')
const REPORT_PATH = path.resolve(__dirname, 'retile-report.md')

// ---------- 阈值（用户确认按此倾向） ----------
const ADOPT_THRESHOLD = 0.75
const REVIEW_THRESHOLD = 0.5
const TMDB_INTERVAL_MS = 250
const ROW_INTERVAL_MS = 50

const ts = () => new Date().toISOString().slice(11, 23)
const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// ---------- TMDB 请求层（凭据 = cron_config tmdb_config，fixedIp 直连同 TmdbMetaService） ----------
const TMDB_HOST = 'api.themoviedb.org'
let tmdbToken = ''
let tmdbFixedIp = ''

function tmdbFetch(apiPath: string, params: Record<string, string> = {}): Promise<any> {
  const url = new URL(apiPath, `https://${TMDB_HOST}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const doRequest = (host: string) =>
    new Promise<any>((resolve, reject) => {
      const req = https.get(
        {
          host,
          path: url.pathname + url.search,
          servername: TMDB_HOST,
          headers: { host: TMDB_HOST, accept: 'application/json', authorization: `Bearer ${tmdbToken}` },
          timeout: 15000
        },
        res => {
          let body = ''
          res.on('data', c => (body += c))
          res.on('end', () => {
            if (res.statusCode && res.statusCode >= 400) return reject(new Error(`TMDB ${res.statusCode}: ${body.slice(0, 120)}`))
            try { resolve(JSON.parse(body)) } catch { reject(new Error(`非 JSON: ${body.slice(0, 120)}`)) }
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('请求超时(15s)')))
      req.on('error', reject)
    })
  return (async () => {
    const first = tmdbFixedIp || TMDB_HOST
    try {
      return await doRequest(first)
    } catch (e) {
      if (first === TMDB_HOST) throw e
      log('WARN', `fixedIp ${first} 失败回退 DNS: ${(e as Error).message.slice(0, 80)}`)
      return doRequest(TMDB_HOST)
    }
  })()
}

let lastTmdbAt = 0
async function tmdb(apiPath: string, params: Record<string, string> = {}): Promise<any> {
  const wait = TMDB_INTERVAL_MS - (Date.now() - lastTmdbAt)
  if (wait > 0) await sleep(wait)
  lastTmdbAt = Date.now()
  return tmdbFetch(apiPath, params)
}

// ---------- 文本工具 ----------
const VIDEO_EXT = /\.(mp4|mkv|avi|rmvb|rm|wmv|iso|mpg|mpeg|flv|mov|m2ts|ts|strm)$/i

/** 剥资源噪声：扩展名/括号组/@组名/画质编码标签/季集/日期/年份/防爬混淆字符/非中英数字字符 */
function cleanName(raw: string): string {
  let s = raw
    .replace(VIDEO_EXT, '')
    .replace(/（[^（]*）|\([^()]*\)|【[^【]*】|\[[^\[\]]*\]/g, ' ')
    .replace(/[@@].*$/, '')
    .replace(/4k|8k|2k|2160p|1080[pi]|720p|480p|h\.?26[45]|x\.?26[45]|hevc|avc|web-?dl|webrip|blu-?ray|bdrip|hdr10?|dolby|dts(-hd)?|aac\d?(\.\d)?|flac|ac3|truehd|atmos|60帧|高清|超清|蓝光|原盘|无水印|完整版|全集|中字|双语|双字|官中|官译|国语|粤语|台配|简体|繁体|字幕|压制|内置|内嵌|内封|外挂|特效|典藏版|修复版|加长版|导演剪辑|末日版|纪念版|remux|remaster(ed)?|finale|end|top\s?\d+|编号|\d+资源|番外|特辑|圣诞|tmdb-?id|imdb|link\d*\.cc\/\S*|ziyuan\d*/gi, ' ')
    .replace(/国英双音|国英双语|默认国音|多音轨|多字幕|音轨|配音|重置版?|重制版?|豪华中文版|中文版|全dlc|打包|存档|系列/g, ' ')
    .replace(/s\d{1,2}\s*e\d{1,3}|s\d{1,2}\s*[-~]\s*s?\d{1,2}|第[一二三四五六七八九十百\d]+[季部集]|season\s*\d{1,2}|\d{1,2}\s*[-~～]\s*\d{1,2}\s*季|\d+\s*季|\d{1,2}\s*[-~～]\s*\d{1,2}/gi, ' ')
    .replace(/\d{1,2}月\d{1,2}[日号]?/g, ' ')
    .replace(/(19|20)\d{2}/g, ' ')
    // 防爬混淆：汉字间夹单个拉丁字母（西x部s世l界）与装饰符号（一丨战丨再丨战）
    .replace(/(?<=\p{Script=Han})[a-z](?=\p{Script=Han})/gi, '')
    .replace(/[丨〓●★☆※■◆▲▼◎◇♦♠♣♥♪~·]+/g, ' ')
    .replace(/[^\p{Script=Han}A-Za-z0-9]+/gu, ' ')
  s = s.toLowerCase()
    // 平台/分类前缀孤立字母（H-黑镜 / Z 纸牌屋）与孤立季标（曼达洛人S01）、汉字后 OL 后缀
    .replace(/(?:^|\s)[a-z](?=\s|$)/g, ' ')
    .replace(/(?<![a-z0-9])s\d{1,2}(?![a-z0-9])/g, ' ')
    .replace(/(?<=\p{Script=Han})ol\b/g, '')
  return s.replace(/\s+/g, ' ').trim()
}

/** 清洗结果的分段（空格切分），供"全串→首段→最长汉字段"重试链；拉丁段须 ≥6 字符防短词误命中（house→豪斯医生） */
function segments(cleaned: string): string[] {
  const parts = cleaned.split(' ').filter(p => /^[\p{Script=Han}]+$/u.test(p) ? p.length >= 2 : p.length >= 6)
  const hanParts = parts.filter(p => /^[\p{Script=Han}]{2,}$/u.test(p))
  const longestHan = hanParts.sort((a, b) => b.length - a.length)[0]
  return [...new Set([cleaned, parts[0] || '', longestHan || ''].filter(p => p && p.length >= 2))]
}

/** bigram Dice 相似度 ∈ [0,1]（中文无分词场景） */
function dice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0
  const bigrams = (s: string) => {
    const set = new Set<string>()
    for (let i = 0; i < s.length - 1; i += 1) set.add(s.slice(i, i + 2))
    return set
  }
  const A = bigrams(a)
  const B = bigrams(b)
  let inter = 0
  for (const g of A) if (B.has(g)) inter += 1
  return (2 * inter) / (A.size + B.size)
}

function extractYear(names: string[]): number | null {
  for (const n of names) {
    for (const m of n.matchAll(/(19[2-9]\d|20[0-2]\d)/g)) {
      const y = Number(m[1])
      if (y >= 1920 && y <= 2027) return y
    }
  }
  return null
}

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
function extractSeason(names: string[]): number | null {
  for (const n of names) {
    let m = n.match(/S(\d{1,2})E\d{1,3}/i) || n.match(/season\s*(\d{1,2})/i)
    if (m) { const v = Number(m[1]); if (v >= 1 && v <= 50) return v }
    m = n.match(/第([一二三四五六七八九十]{1,3}|\d{1,2})季/)
    if (m) {
      const v = /^\d+$/.test(m[1]) ? Number(m[1]) : m[1].length === 1 ? CN_NUM[m[1]] : m[1] === '十' ? 10 : null
      if (v && v >= 1 && v <= 50) return v
    }
  }
  return null
}

// ---------- 文件树遍历 ----------
interface Collected { rootName: string | null; videoNames: string[]; dirNames: string[]; allNames: string[] }

function collectTree(node: any, out: Collected, isRoot = true): void {
  if (!node || typeof node.name !== 'string') return
  out.allNames.push(node.name)
  if (isRoot) out.rootName = node.name
  if (node.type === 'dir') out.dirNames.push(node.name)
  else if (VIDEO_EXT.test(node.name)) out.videoNames.push(node.name)
  if (Array.isArray(node.children)) for (const c of node.children) collectTree(c, out, false)
}

/** 主判定名：树根名清洗后非空优先，否则首个非空视频文件名，再退目录名 */
function pickPrimary(c: Collected): { raw: string; cleaned: string } | null {
  const candidates = [c.rootName, ...c.videoNames, ...c.dirNames].filter(Boolean) as string[]
  for (const raw of candidates) {
    const cleaned = cleanName(raw)
    if (cleaned.length >= 2) return { raw, cleaned }
  }
  return null
}

// ---------- TMDB 检索与判定 ----------
interface Candidate {
  id: number
  type: 'movie' | 'tv'
  zh: string
  original: string
  year: number | null
  popularity: number
}

const searchCache = new Map<string, Candidate[]>()   // 清洗名[|year] → 候选
const altCache = new Map<string, string[]>()         // type:id → 别名池
const detailCache = new Map<string, any>()           // type:id → 详情

async function searchCandidates(cleaned: string, year: number | null): Promise<Candidate[]> {
  const key = `${cleaned}|${year ?? ''}`
  const hit = searchCache.get(key)
  if (hit) return hit
  const toCands = (json: any, type: 'movie' | 'tv'): Candidate[] =>
    (json?.results || []).slice(0, 5).map((r: any) => ({
      id: r.id,
      type,
      zh: r.title || r.name || '',
      original: r.original_title || r.original_name || '',
      year: Number((r.release_date || r.first_air_date || '').slice(0, 4)) || null,
      popularity: r.popularity ?? 0
    }))
  const params = (extra: Record<string, string>) => ({ query: cleaned, language: 'zh-CN', ...extra })
  const [movie, tv] = await Promise.all([
    tmdb('/3/search/movie', year ? params({ year: String(year) }) : params()).catch(() => null),
    tmdb('/3/search/tv', year ? params({ first_air_date_year: String(year) }) : params()).catch(() => null)
  ])
  const cands = [...toCands(movie, 'movie'), ...toCands(tv, 'tv')]
  searchCache.set(key, cands)
  return cands
}

async function altTitles(c: Candidate): Promise<string[]> {
  const key = `${c.type}:${c.id}`
  const hit = altCache.get(key)
  if (hit) return hit
  const json = await tmdb(`/3/${c.type}/${c.id}/alternative_titles`, { language: 'zh-CN' }).catch(() => null)
  const list: string[] = json?.titles?.map((t: any) => t.title) || json?.results?.map((t: any) => t.title) || []
  altCache.set(key, list)
  return list
}

interface Scored extends Candidate { sim: number; matchedVia: string }

async function scoreCandidate(c: Candidate, cleaned: string, treeYear: number | null, withAlt: boolean): Promise<Scored> {
  const pool: Array<[string, string]> = [
    [cleanName(c.zh), 'zh'],
    [cleanName(c.original), 'original']
  ]
  if (withAlt) for (const alt of await altTitles(c)) pool.push([cleanName(alt), 'alt'])
  let sim = 0
  let via = ''
  for (const [name, tag] of pool) {
    if (!name) continue
    const s = dice(cleaned, name)
    if (s > sim) { sim = s; via = `${tag}:${name}` }
  }
  // 年份强冲突降权（树名年份与候选年份差 ≥2 年）
  if (treeYear && c.year && Math.abs(treeYear - c.year) >= 2) sim *= 0.7
  return { ...c, sim: Math.round(sim * 1000) / 1000, matchedVia: via }
}

async function fetchDetail(c: Candidate): Promise<any> {
  const key = `${c.type}:${c.id}`
  const hit = detailCache.get(key)
  if (hit) return hit
  const detail = await tmdb(`/3/${c.type}/${c.id}`, { language: 'zh-CN' })
  detailCache.set(key, detail)
  return detail
}

// ---------- 主流程 ----------
interface RowResult {
  id: string
  oldTitle: string
  treeName: string
  newTitle?: string
  score?: number
  basis?: string
  decision: 'adopt' | 'review' | 'unmatched' | 'failed'
  note?: string
}

/** L2/L3 判定：query 重试链（全串→首段→最长汉字段）逐段完整判定——某段 adopt/review 即停；
 *  全串搜到垃圾结果（sim 过低）不算命中，继续试更纯的段（黑镜S01-S07季合集→黑镜） */
async function judge(conn: any, r: RowResult, cleaned: string, treeYear: number | null, collected: Collected, label = 'tree'): Promise<'adopt' | 'review' | 'none'> {
  const queries = segments(cleaned)
  const seasonHint = extractSeason(collected.allNames) !== null
  let lastNote = ''

  for (const q of queries) {
    // 双池：带年份（精确）→ 无年份（兜底）。带年搜到同名垃圾（黑镜2025→白雪公主之魔镜魔镜）
    // 时 sim 过低不算命中，继续无年池让本体进场
    const pools: Candidate[][] = []
    const yearHit = await searchCandidates(q, treeYear)
    if (yearHit.length) pools.push(yearHit)
    if (treeYear) {
      const bare = await searchCandidates(q, null)
      if (bare.length) pools.push(bare.filter(c => !yearHit.some(y => y.id === c.id && y.type === c.type)))
    }

    for (const cands of pools) {
      const runScore = (withAlt: boolean) =>
        Promise.all(cands.map(c => scoreCandidate(c, q, treeYear, withAlt)))
          .then(list => list.sort((a, b) =>
            b.sim - a.sim ||
            (seasonHint ? Number(b.type === 'tv') - Number(a.type === 'tv') : 0) ||
            b.popularity - a.popularity))
      let best = (await runScore(false))[0]
      // 分数不足，或"树名带季却判成电影"（龙之家族第二季→动画电影，正主是 tv 龙族）
      // → 拉别名池重算（tv 别名常含大陆通用名）
      if (best && (best.sim < ADOPT_THRESHOLD || (seasonHint && best.type === 'movie'))) {
        best = (await runScore(true))[0]
      }

      if (best && best.sim >= ADOPT_THRESHOLD) {
        await adopt(conn, r, best, collected, `${label}:${q.slice(0, 20)}→${best.matchedVia}`)
        return 'adopt'
      }
      if (best && best.sim >= REVIEW_THRESHOLD) {
        // 人工复核确认后（--adopt-review）灰度带直接采信落库
        if (ADOPT_REVIEW && APPLY) {
          await adopt(conn, r, best, collected, `${label}(review-adopt):${best.matchedVia}`)
          return 'adopt'
        }
        r.decision = 'review'
        r.newTitle = `${best.zh}${best.year ? ` (${best.year})` : ''}`
        r.score = best.sim
        r.basis = `${label}:${best.matchedVia}`
        return 'review'
      }
      if (best) lastNote = `最佳候选不符（${best.zh}=${best.sim}）`
    }
  }
  if (lastNote) r.note = lastNote
  return 'none'
}

async function main(): Promise<void> {
  log('INFO', `mode=${APPLY ? 'APPLY' : 'DRY-RUN'}（DB ${process.env.DATABASE_HOST}:${process.env.DATABASE_PORT}/${process.env.DATABASE_NAME}）`)
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })

  // TMDB 凭据（cron_config 单一数据源）
  const [cfgRows]: any[] = await conn.query(`SELECT configValue FROM cron_config WHERE configKey = 'tmdb_config' LIMIT 1`)
  const tmdbCfg = JSON.parse(cfgRows[0]?.configValue || '{}')
  tmdbToken = tmdbCfg.accessToken || ''
  tmdbFixedIp = tmdbCfg.fixedIp || ''
  if (!tmdbToken) { log('ERROR', 'cron_config tmdb_config 缺 accessToken'); process.exit(1) }
  log('INFO', `TMDB 凭据已加载（fixedIp=${tmdbFixedIp || '无，走 DNS'}）`)

  const [rows]: any[] = ONLY_IDS.length
    ? await conn.query(
        `SELECT id, title, platform, fileTree FROM share
          WHERE deletedAt IS NULL AND (${ONLY_IDS.map(() => 'id LIKE ?').join(' OR ')}) ORDER BY id`,
        ONLY_IDS.map((p: string) => `${p}%`))
    : await conn.query(`SELECT id, title, platform, fileTree FROM share
        WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND fileTree <> '' AND fileTree <> 'null' ORDER BY id`)
  log('INFO', `待处理（有文件树）：${rows.length} 条`)

  const results: RowResult[] = []
  for (const row of rows) {
    const r: RowResult = { id: row.id, oldTitle: row.title || '', treeName: '', decision: 'unmatched' }
    try {
      let tree: any
      try { tree = typeof row.fileTree === 'string' ? JSON.parse(row.fileTree) : row.fileTree } catch { tree = null }
      const collected: Collected = { rootName: null, videoNames: [], dirNames: [], allNames: [] }
      collectTree(tree?.tree ?? tree, collected)
      r.treeName = collected.rootName || collected.videoNames[0] || ''
      if (!collected.allNames.length) { r.note = '树解析为空'; results.push(r); continue }

      // L1 ID 直查（终判）：IMDb tt 号 / {tmdbid=N} 标记
      const imdb = collected.allNames.map(n => n.match(/tt(\d{7,8})/i)?.[1]).find(Boolean)
      const tmdbIdHit = collected.allNames.map(n => n.match(/tmdb-?id[=\s:]*(\d{1,8})/i)?.[1]).find(Boolean)
      if (imdb) {
        const found = await tmdb('/3/find/' + imdb, { external_source: 'imdb_id', language: 'zh-CN' }).catch(() => null)
        const pick =
          found?.movie_results?.[0] ? { item: found.movie_results[0], type: 'movie' as const } :
          found?.tv_results?.[0] ? { item: found.tv_results[0], type: 'tv' as const } : null
        if (pick) {
          await adopt(conn, r, { id: pick.item.id, type: pick.type, zh: pick.item.title || pick.item.name || '', original: '', year: null, popularity: 0 }, collected, `imdb-id:tt${imdb}`)
          results.push(r)
          continue
        }
      } else if (tmdbIdHit) {
        const id = Number(tmdbIdHit)
        const tryType = async (type: 'movie' | 'tv') => tmdb(`/3/${type}/${id}`, { language: 'zh-CN' }).catch(() => null)
        const movieDetail = await tryType('movie')
        const detail = (movieDetail && movieDetail.id) ? { d: movieDetail, type: 'movie' as const } : (() => { const t = null; return t })()
        const final = detail ?? await (async () => { const tv = await tryType('tv'); return tv && tv.id ? { d: tv, type: 'tv' as const } : null })()
        if (final) {
          await adopt(conn, r, { id, type: final.type, zh: final.d.title || final.d.name || '', original: '', year: null, popularity: 0 }, collected, `tmdbid:${id}`)
          results.push(r)
          continue
        }
      }

      // L2/L3 清洗树名 → search（全串→首段→最长汉字段重试链）→ dice
      const primary = pickPrimary(collected)
      const treeYear = extractYear(collected.allNames)
      const judged = primary ? await judge(conn, r, primary.cleaned, treeYear, collected) : 'none'
      if (judged === 'none' && primary) {
        r.note = r.note || `树名无判定（"${primary.cleaned}"）`
      }

      // 树无效 → 旧 title 兜底重判（树是广告/垃圾名，title 本身可能就对）
      if (judged === 'none') {
        const tCleaned = cleanName(r.oldTitle)
        if (tCleaned.length >= 2) {
          const viaTitle = await judge(conn, r, tCleaned, treeYear, collected, 'title-fallback')
          if (viaTitle === 'none') r.note = (r.note ? r.note + '；' : '') + `title 兜底也无判定（"${tCleaned}"）`
        } else if (!primary) {
          r.note = '树名与 title 清洗后均为空（垃圾名）'
        }
      }
    } catch (e: any) {
      r.decision = 'failed'
      r.note = e?.message?.slice(0, 120) || String(e)
    }
    results.push(r)
    if (results.length % 25 === 0) log('INFO', `进度 ${results.length}/${rows.length}`)
    await sleep(ROW_INTERVAL_MS)
  }

  writeReport(results)
  const stat = (d: string) => results.filter(r => r.decision === d).length
  log('DONE', `采信 ${stat('adopt')} / 复核 ${stat('review')} / 未匹配 ${stat('unmatched')} / 失败 ${stat('failed')}（共 ${results.length}）`)
  log('DONE', `报告：${REPORT_PATH}`)
  if (!APPLY) log('DONE', 'dry-run 未写库，确认后加 --apply')
  await conn.end()
}

/** 采信：取详情 → 组 TmdbMetaColumn → APPLY 时 UPDATE title/tmdbMeta */
async function adopt(conn: any, r: RowResult, c: Candidate, collected: Collected, basis: string): Promise<void> {
  const detail = await fetchDetail(c)
  const releaseDate = detail.release_date || detail.first_air_date || null
  const season = c.type === 'tv' ? extractSeason(collected.allNames) : null
  const zhTitle = detail.title || detail.name || c.zh
  const finalTitle = season && season > 1 ? `${zhTitle} 第${season}季` : zhTitle
  r.decision = 'adopt'
  r.newTitle = finalTitle
  r.score = basis.startsWith('imdb') ? 1 : undefined
  r.basis = basis
  if (!APPLY) return
  const meta = {
    tmdbId: detail.id,
    mediaType: c.type,
    title: zhTitle,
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
  await conn.query(`UPDATE share SET title = ?, tmdbMeta = ? WHERE id = ?`, [finalTitle, JSON.stringify(meta), r.id])
  log('APPLY', `${r.id.slice(0, 8)} "${r.oldTitle.slice(0, 30)}" → "${finalTitle}"`)
}

function writeReport(results: RowResult[]): void {
  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  const stat = (d: string) => results.filter(r => r.decision === d).length
  const esc = (s?: string) => (s || '').replace(/\|/g, '\\|').slice(0, 60)
  const section = (title: string, ds: string) => {
    const list = results.filter(r => r.decision === ds)
    if (!list.length) return `\n## ${title}\n\n（无）\n`
    return `\n## ${title}（${list.length}）\n\n| id | 旧 title | 树名 | → 新 title | score | 依据 | 备注 |\n|---|---|---|---|---|---|---|\n` +
      list.map(r => `| ${r.id.slice(0, 8)} | ${esc(r.oldTitle)} | ${esc(r.treeName)} | ${esc(r.newTitle) || '-'} | ${r.score ?? '-'} | ${esc(r.basis)} | ${esc(r.note)} |`).join('\n') + '\n'
  }
  const md = `# retile-by-tree 报告（${now}${APPLY ? '，APPLY 已落库' : '，dry-run'}）

**判定**：dice ≥ ${ADOPT_THRESHOLD} 采信 / ${REVIEW_THRESHOLD}~${ADOPT_THRESHOLD} 复核 / 其余未匹配；IMDb ID 直查为终判。

**统计**：总 ${results.length}，采信 ${stat('adopt')}，复核 ${stat('review')}，未匹配 ${stat('unmatched')}，失败 ${stat('failed')}
${section('采信（apply 已/将更新 title+tmdbMeta）', 'adopt')}${section('复核（灰度带，不动数据）', 'review')}${section('未匹配', 'unmatched')}${section('失败', 'failed')}`
  fs.writeFileSync(REPORT_PATH, md, 'utf8')
}

main().catch(e => {
  console.error('[retile] 致命错误:', e)
  process.exit(1)
})
