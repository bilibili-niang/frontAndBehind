/**
 * collect-candidates: 只做分桶 + 调 TMDB 拉候选；不做选判。
 * 输出 judgement.json：我读每条的 candidates 自己判（confirm/pick-other/reject）
 *
 * 运行（backend/apps/crossPlatformBackend 下）：
 *   npx tsx ../../../.temp/tmdb-rematch/collect-candidates.mts
 */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))

const POOL = path.join(__dirname, 'pool.json')
const BASE = 'http://localhost:3279/api'
const ADMIN = { userName: 'admin', password: '123456' }

// ---------- 工具 ----------
function cleanSearchTitle(name: string): string {
  return String(name || '')
    .replace(/\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
function extractYearFromName(name: string): number | null {
  const m = String(name).match(/[\[(](\d{4})[\])]/)
  return m ? Number(m[1]) : null
}
function collectAllNames(node: any, acc: string[] = []): string[] {
  if (!node) return acc
  if (node.name) acc.push(node.name)
  if (Array.isArray(node.children)) for (const c of node.children) collectAllNames(c, acc)
  return acc
}
function isLikelyNonMedia(tree: any): { yes: boolean; reason: string } {
  const rootName: string = tree?.tree?.name || ''
  const leaves = collectAllNames(tree?.tree).map(n => n.toLowerCase())
  const text = (rootName + ' ' + leaves.join(' ')).toLowerCase()
  const hasVideo = /\.(mp4|mkv|avi|mov|wmv|flv|webm|ts|m4v|rmvb|mp3|flac|m4a)\b/.test(text)
  const nonMediaExt = /\.(apk|ipa|exe|zip|rar|7z|iso|torrent|pdf|txt|epub|mobi|azw3?|docx?|xlsx?|pptx?)\b/.test(text)
  const badKw = /课程|教程|培训|讲义|合集|手册|小说|漫画|连环画|破解|会员版|免广告|去广告|汉化|绿色版|增强版|工具集|安装包|刷机|固件|字体|主题|壁纸|头像|杂志|图集|写真/.test(text)
  if (nonMediaExt && badKw) return { yes: true, reason: '非影视：扩展名+资源站词' }
  if (nonMediaExt && !hasVideo) return { yes: true, reason: '非影视文件后缀为主' }
  if (badKw && !hasVideo) return { yes: true, reason: '资源站词为主' }
  return { yes: false, reason: '' }
}
function isMultiOrCollection(name: string): { yes: boolean; reason: string } {
  const text = String(name || '')
  if (/\d+\s*[-–~]\s*\d+\s*(部|集|季)/.test(text)) return { yes: true, reason: '多部合集' }
  if (/全\s*\d+\s*集/.test(text)) return { yes: true, reason: '全集' }
  if (/[第\d]\s*[-–]\s*\d+\s*部/.test(text)) return { yes: true, reason: '多部' }
  if (/\+\s*电影版|\+\s*特别|\+\s*ova/.test(text)) return { yes: true, reason: '含衍生' }
  if (/合集|全集|打包|合辑|套装|box/i.test(text)) return { yes: true, reason: '合集' }
  return { yes: false, reason: '' }
}

// ---------- TMDB ----------
let tokenCache: string | null = null
async function login(): Promise<string> {
  if (tokenCache) return tokenCache
  const res = await fetch(`${BASE}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) })
  const j: any = await res.json()
  if (!j?.success || !j?.data?.token) throw new Error('login failed')
  tokenCache = j.data.token
  return tokenCache!
}
async function searchTmdb(query: string, type: 'movie' | 'tv'): Promise<any[]> {
  if (!query) return []
  try {
    const token = await login()
    const url = `${BASE}/admin/share/tmdb-search?query=${encodeURIComponent(query)}&type=${type}&page=1`
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    const j: any = await res.json()
    return j?.success ? (j.data?.results || []).slice(0, 5) : []
  } catch { return [] }
}

type Item = { id: string; title: string; searchQuery: string; platform: string; meta: any; fileTree: any }

async function collectOne(it: Item) {
  const treeName: string = it.fileTree?.tree?.name || ''
  const treeYear = extractYearFromName(treeName)
  const treeClean = cleanSearchTitle(treeName)
  const meta = it.meta || {}

  const nonMedia = isLikelyNonMedia(it.fileTree)
  if (nonMedia.yes) {
    return {
      id: it.id, bucket: 'B0_non_media',
      input: { title: it.title, searchQuery: it.searchQuery, treeName, treeYear, meta: { tmdbId: meta.tmdbId, title: meta.title, year: meta.year, originalTitle: meta.originalTitle, mediaType: meta.mediaType } },
      candidates: [],
      note: `非影视：${nonMedia.reason}`
    }
  }
  const multi = isMultiOrCollection(treeName)
  if (multi.yes) {
    return {
      id: it.id, bucket: 'B1_collection',
      input: { title: it.title, searchQuery: it.searchQuery, treeName, treeYear, meta: { tmdbId: meta.tmdbId, title: meta.title, year: meta.year } },
      candidates: [],
      note: `合集：${multi.reason}`
    }
  }

  // 决定类型
  const isTv = /S\d{1,2}|E\d{1,2}|全\s*\d+\s*集|第\s*\d+\s*集|ep\d+|\(TV\)|\(Series\)|TV\s*Series/i.test(treeName)
  const type: 'movie' | 'tv' = isTv ? 'tv' : 'movie'

  // 三关键词拉候选：treeClean > searchQuery > title
  const keys = [treeClean, it.searchQuery, it.title].filter(Boolean).filter((q, i, a) => a.indexOf(q) === i)
  const allCandMap = new Map<number, any>()
  const queries: { q: string; hits: any[] }[] = []
  for (const q of keys) {
    const hits = await searchTmdb(q, type)
    queries.push({ q, hits })
    for (const h of hits) if (!allCandMap.has(h.tmdbId)) allCandMap.set(h.tmdbId, h)
  }
  const cands = [...allCandMap.values()].slice(0, 8)

  return {
    id: it.id, bucket: 'B2_media',
    input: { title: it.title, searchQuery: it.searchQuery, treeName, treeYear, type, meta: { tmdbId: meta.tmdbId, title: meta.title, year: meta.year, originalTitle: meta.originalTitle, mediaType: meta.mediaType } },
    candidates: cands.map((c: any) => ({ tmdbId: c.tmdbId, title: c.title, originalTitle: c.originalTitle, year: c.year, voteAverage: c.voteAverage, mediaType: c.mediaType })),
    queries: queries.map(q => ({ q, hitCount: q.hits.length })),
    note: ''
  }
}

async function main() {
  const pool: Item[] = JSON.parse(fs.readFileSync(POOL, 'utf8'))
  console.log(`载入 ${pool.length} 条；拉候选中…\n`)
  const out: any[] = []
  for (let i = 0; i < pool.length; i++) {
    const it = pool[i]
    process.stdout.write(`[${i + 1}/${pool.length}] ${it.id.slice(0, 8)}\r`)
    try {
      out.push(await collectOne(it))
    } catch (e: any) {
      out.push({ id: it.id, bucket: 'ERR', error: e?.message || String(e) })
    }
  }
  console.log()
  const stat: Record<string, number> = {}
  for (const r of out) stat[r.bucket] = (stat[r.bucket] || 0) + 1
  console.log('===== 分桶统计 =====')
  console.log(JSON.stringify(stat, null, 2))
  fs.writeFileSync(path.join(__dirname, 'judgement.json'), JSON.stringify(out, null, 2))
  console.log(`\n已写 judgement.json（${out.length} 条）`)
}
main().catch(e => { console.error('❌', e?.message || e); process.exit(1) })
