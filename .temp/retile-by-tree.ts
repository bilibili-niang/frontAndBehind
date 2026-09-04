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
 * 跑法（cwd 必须是 app 目录，alias @ = cwd/src）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/retile-by-tree.ts          # dry-run（默认，只出报告）
 *   npx tsx ../../../.temp/retile-by-tree.ts --apply  # 按同套判定落库
 */
import { addAliases } from 'module-alias'
import path from 'path'
import fs from 'fs'
import dotenv from 'dotenv'
import https from 'node:https'

// ---- 别名与环境（main.ts 同款；必须在动态 import app 模块之前执行）----
addAliases({ '@': path.resolve(process.cwd(), 'src') })
const NODE_ENV = process.env.NODE_ENV || 'development'
const envPath = path.resolve(process.cwd(), `.env.${NODE_ENV}`)
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath })
  console.log(`[retile] 加载 ${path.basename(envPath)}（远程库 ${process.env.MYSQL_HOST || process.env.DB_HOST || '?'}）`)
} else {
  dotenv.config()
  console.log('[retile] 加载 .env')
}

const APPLY = process.argv.includes('--apply')
const REPORT_PATH = path.resolve(process.cwd(), '../../../.temp/retile-report.md')

// ---------- 阈值（用户确认按此倾向） ----------
const ADOPT_THRESHOLD = 0.75
const REVIEW_THRESHOLD = 0.5
const TMDB_INTERVAL_MS = 250
const ROW_INTERVAL_MS = 50

// ---------- TMDB 请求层（凭据复用 cron_config tmdb_config，fixedIp 直连同 TmdbMetaService） ----------
const TMDB_HOST = 'api.themoviedb.org'
let tmdbToken = ''
let tmdbFixedIp = ''

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function tmdbFetch(apiPath: string, params: Record<string, string> = {}): Promise<any> {
  const url = new URL(apiPath, `https://${TMDB_HOST}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const doRequest = (host: string, timeoutMs = 15000) =>
    new Promise<any>((resolve, reject) => {
      const req = https.get(
        {
          host,
          path: url.pathname + url.search,
          servername: TMDB_HOST,
          headers: { host: TMDB_HOST, accept: 'application/json', authorization: `Bearer ${tmdbToken}` },
          timeout: timeoutMs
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
      req.on('timeout', () => req.destroy(new Error('请求超时')))
      req.on('error', reject)
    })
  return (async () => {
    const first = tmdbFixedIp || TMDB_HOST
    try {
      return await doRequest(first)
    } catch (e) {
      if (first === TMDB_HOST) throw e
      console.warn(`[retile] fixedIp ${first} 失败回退 DNS: ${(e as Error).message.slice(0, 80)}`)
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

/** 剥资源噪声：扩展名/括号组/@组名/画质编码标签/季集/日期/年份/非中英数字字符 */
function cleanName(raw: string): string {
  let s = raw
    .replace(VIDEO_EXT, '')
    .replace(/（[^（]*）|\([^()]*\)|【[^【]*】|\[[^\[\]]*\]/g, ' ')
    .replace(/[@@].*$/, '')
    .replace(/4k|8k|2k|2160p|1080[pi]|720p|480p|h\.?26[45]|x\.?26[45]|hevc|avc|web-?dl|webrip|blu-?ray|bdrip|hdr10?|dolby|dts(-hd)?|aac\d?(\.\d)?|flac|ac3|truehd|atmos|60帧|高清|超清|蓝光|原盘|无水印|完整版|全集|中字|双语|双字|官中|官译|国语|粤语|台配|简体|繁体|字幕|压制|内置|典藏版|修复版|加长版|导演剪辑|末日版|纪念版|remux|finale|end/gi, ' ')
    .replace(/s\d{1,2}\s*e\d{1,3}/gi, ' ')
    .replace(/第[一二三四五六七八九十百\d]+[季部集]|season\s*\d{1,2}/gi, ' ')
    .replace(/\d{1,2}月\d{1,2}[日号]?/g, ' ')
    .replace(/(19|20)\d{2}/g, ' ')
    .replace(/[^\p{Script=Han}a-z0-9]+/gu, ' ')
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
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

const searchCache = new Map<string, Candidate[]>()      // 清洗名[|year] → 候选
const altCache = new Map<string, string[]>()            // type:id → 别名池
const detailCache = new Map<string, any>()              // type:id → 详情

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
  if (withAlt) for (const alt of await altTitles(c)) pool.push([cleanName(alt), `alt`])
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

async function main() {
  const { default: seq } = await import('@/config/db')
  const { tmdbMetaService } = await import('@/service/Share/TmdbMetaService')

  const cfg = await tmdbMetaService.getConfig()
  tmdbToken = cfg.accessToken
  tmdbFixedIp = cfg.fixedIp || ''
  console.log(`[retile] TMDB 凭据已加载（fixedIp=${tmdbFixedIp || '无，走 DNS'}）`)

  const [cntRow] = await seq.query(
    `SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND fileTree <> '' AND fileTree <> 'null'`
  )
  console.log(`[retile] 待处理（有文件树）：${(cntRow as any)[0].n} 条`)

  const [rows] = await seq.query(
    `SELECT id, title, platform, searchQuery, fileTree, tmdbMeta
     FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND fileTree <> '' AND fileTree <> 'null'
     ORDER BY id`
  ) as [any[], any]

  const results: RowResult[] = []
  for (const row of rows) {
    const r: RowResult = { id: row.id, oldTitle: row.title || '', treeName: '', decision: 'unmatched' }
    try {
      let tree: any
      try { tree = typeof row.fileTree === 'string' ? JSON.parse(row.fileTree) : row.fileTree } catch { tree = null }
      const collected: Collected = { rootName: null, videoNames: [], dirNames: [], allNames: [] }
      collectTree(tree?.tree ?? tree, collected)
      r.treeName = collected.rootName || collected.videoNames[0] || ''
      if (!collected.allNames.length) { r.decision = 'unmatched'; r.note = '树解析为空'; results.push(r); continue }

      // L1 IMDb ID 直查（终判）
      const imdb = collected.allNames.map(n => n.match(/tt(\d{7,8})/i)?.[1]).find(Boolean)
      if (imdb) {
        const found = await tmdb('/3/find/' + imdb, { external_source: 'imdb_id', language: 'zh-CN' }).catch(() => null)
        const pick =
          found?.movie_results?.[0] ? { item: found.movie_results[0], type: 'movie' as const } :
          found?.tv_results?.[0] ? { item: found.tv_results[0], type: 'tv' as const } : null
        if (pick) {
          await adopt(seq, r, { id: pick.item.id, type: pick.type, zh: pick.item.title || pick.item.name || '', original: '', year: null, popularity: 0 }, collected, `imdb-id:tt${imdb}`)
          results.push(r)
          continue
        }
      }

      // L2/L3 清洗树名 → search → dice
      const primary = pickPrimary(collected)
      if (!primary) { r.decision = 'unmatched'; r.note = '树名清洗后为空（垃圾名）'; results.push(r); continue }
      const treeYear = extractYear(collected.allNames)
      let cands = await searchCandidates(primary.cleaned, treeYear)
      if (!cands.length && treeYear) cands = await searchCandidates(primary.cleaned, null)

      if (!cands.length) { r.decision = 'unmatched'; r.note = `TMDB 无结果（"${primary.cleaned}"）`; results.push(r); continue }

      let scored = (await Promise.all(cands.map(c => scoreCandidate(c, primary.cleaned, treeYear, false)))).sort((a, b) => b.sim - a.sim)
      if (scored[0].sim < ADOPT_THRESHOLD) {
        // 拉别名池重算一轮（港台译名/原名变体）
        scored = (await Promise.all(cands.map(c => scoreCandidate(c, primary.cleaned, treeYear, true)))).sort((a, b) => b.sim - a.sim)
      }
      const best = scored[0]
      if (best.sim >= ADOPT_THRESHOLD) {
        await adopt(seq, r, best, collected, `search:${best.matchedVia}`)
      } else if (best.sim >= REVIEW_THRESHOLD) {
        r.decision = 'review'
        r.newTitle = `${best.zh}${best.year ? ` (${best.year})` : ''}`
        r.score = best.sim
        r.basis = best.matchedVia
      } else {
        r.decision = 'unmatched'
        r.note = `最佳候选不符（${best.zh}=${best.sim}）`
      }
    } catch (e: any) {
      r.decision = 'failed'
      r.note = e?.message?.slice(0, 120) || String(e)
    }
    results.push(r)
    if (results.length % 25 === 0) console.log(`[retile] 进度 ${results.length}/${rows.length}`)
    await sleep(ROW_INTERVAL_MS)
  }

  writeReport(results)
  const stat = (d: string) => results.filter(r => r.decision === d).length
  console.log(`\n[retile] 完成：采信 ${stat('adopt')} / 复核 ${stat('review')} / 未匹配 ${stat('unmatched')} / 失败 ${stat('failed')}（共 ${results.length}）`)
  console.log(`[retile] 报告：${REPORT_PATH}`)
  if (!APPLY) console.log('[retile] dry-run 模式，未写库。确认后加 --apply 执行')
  await seq.close()
}

/** 采信：取详情 → 组 TmdbMetaColumn → APPLY 时 UPDATE title/tmdbMeta */
async function adopt(seq: any, r: RowResult, c: Candidate, collected: Collected, basis: string): Promise<void> {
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
  await (seq.models.Share as any).update(
    { title: finalTitle, tmdbMeta: meta },
    { where: { id: r.id } }
  )
  console.log(`[retile][apply] ${r.id.slice(0, 8)} "${r.oldTitle.slice(0, 30)}" → "${finalTitle}"`)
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
