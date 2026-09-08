/**
 * 自治重绑：扫描 pool.json，对每条做分桶 + 自动重绑建议，输出 corrections.json
 * 规则全本地，不调 LLM；DB 一行不动；改判前 after 字段先标记，不实际写库
 *
 * 运行（backend/apps/crossPlatformBackend 下）：
 *   npx tsx ../../../.temp/tmdb-rematch/rematch.ts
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
function uniq(s: string) {
  return String(s || '')
    .replace(/[\[\]【】（）()「」『』《》〈〉]/g, '')
    .replace(/[\s\-_]+/g, '')
    .toLowerCase()
}
function extractYearFromName(name: string): number | null {
  // 优先 [xxxx]、[xxxx-xxxx]、(xxxx)，其次裸 4 位
  const m1 = String(name).match(/[\[(](\d{4})[\])]/) || String(name).match(/(\d{4})[-–]\d{4}/) || String(name).match(/(?:^|[^\d])(\d{4})(?=[^\d]|$)/)
  return m1 ? Number(m1[1]) : null
}
function cleanSearchTitle(name: string): string {
  // 去 [年份][分辨率][体积][音轨] 等尾部方括号段
  return String(name || '')
    .replace(/\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
function isLikelyNonMedia(tree: any): { yes: boolean; reason: string } {
  const rootName: string = tree?.tree?.name || ''
  const leaves = collectAllNames(tree?.tree).map(n => n.toLowerCase())
  const text = (rootName + ' ' + leaves.join(' ')).toLowerCase()
  // 强非影视：明显的非视频后缀（叶子级）
  const nonMediaExt = /\.(apk|ipa|exe|zip|rar|7z|iso|torrent|pdf|txt|epub|mobi|azw3?|docx?|xlsx?|pptx?)\b/.test(text)
  // 强非影视：典型资源站打包词
  const badKw = /课程|教程|培训|讲义|合集|手册|小说|漫画|连环画|破解|会员版|免广告|去广告|汉化|绿色版|增强版|工具集|安装包|刷机|固件|字体|主题|壁纸|头像|杂志|图集|写真/.test(text)
  if (nonMediaExt && badKw) return { yes: true, reason: '非影视：扩展名+资源站词' }
  if (nonMediaExt && !/\.(mp4|mkv|avi|mov|wmv|flv|webm|ts|m4v|rmvb|mp3|flac|m4a)\b/.test(text)) {
    return { yes: true, reason: '非影视文件后缀为主' }
  }
  if (badKw && !/\.(mp4|mkv|avi|mov|wmv|flv|webm|ts|m4v|rmvb|mp3|flac|m4a)\b/.test(text)) {
    return { yes: true, reason: '资源站词为主' }
  }
  return { yes: false, reason: '' }
}
function collectAllNames(node: any, acc: string[] = []): string[] {
  if (!node) return acc
  if (node.name) acc.push(node.name)
  if (Array.isArray(node.children)) for (const c of node.children) collectAllNames(c, acc)
  return acc
}
function isMultiOrCollection(name: string): { yes: boolean; reason: string } {
  const text = String(name || '')
  // x-x部 / 全xx集 / 第1-9部 / 三部 / 1-3 / + / 多季
  if (/\d+\s*[-–~]\s*\d+\s*(部|集|季|季)/.test(text)) return { yes: true, reason: '多部合集' }
  if (/全\s*\d+\s*集/.test(text)) return { yes: true, reason: '全集' }
  if (/[第\d]\s*[-–]\s*\d+\s*部/.test(text)) return { yes: true, reason: '多部' }
  if (/\+\s*电影版|\+\s*特别|\+\s*ova/.test(text)) return { yes: true, reason: '含衍生' }
  if (/合集|全集|打包|合辑|套装|box/i.test(text)) return { yes: true, reason: '合集' }
  return { yes: false, reason: '' }
}

// ---------- TMDB 调用（走本地后端接口，复用其 tmdbGet + DNS 绕过） ----------
let tokenCache: string | null = null
async function login(): Promise<string> {
  if (tokenCache) return tokenCache
  const res = await fetch(`${BASE}/user/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ADMIN)
  })
  const j: any = await res.json()
  if (!j?.success || !j?.data?.token) throw new Error('login failed: ' + JSON.stringify(j))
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
    return j?.success ? (j.data?.results || []) : []
  } catch { return [] }
}
function pickBest(cands: any[], fileName: string, yearHint: number | null): { pick: any; reason: string } | null {
  if (!cands.length) return null
  const fileKey = uniq(cleanSearchTitle(fileName))
  const filePlain = cleanSearchTitle(fileName)
  let scored = cands.map((c: any) => {
    const titleKey = uniq(c.title || '')
    const origKey = uniq(c.originalTitle || '')
    const year = c.year ? Number(c.year) : null
    let score = 0
    const reason: string[] = []
    if (yearHint && year === yearHint) { score += 100; reason.push(`年份命中 ${yearHint}`) }
    else if (yearHint && year && Math.abs(year - yearHint) <= 1) { score += 30; reason.push(`年份近${year}`) }
    if (titleKey && fileKey) {
      if (titleKey === fileKey) { score += 80; reason.push('标题完全相等') }
      else if (titleKey.includes(fileKey) || fileKey.includes(titleKey)) { score += 50; reason.push('标题包含') }
    }
    if (origKey && (origKey.includes(fileKey) || fileKey.includes(origKey))) { score += 30; reason.push('原名匹配') }
    if (typeof c.voteAverage === 'number' && c.voteAverage > 0) {
      score += Math.min(c.voteAverage, 10)
      reason.push(`+vote${c.voteAverage.toFixed(1)}`)
    }
    return { c, score, reason: reason.join('|'), titleKey }
  }).sort((a, b) => b.score - a.score)
  const top = scored[0]
  const second = scored[1]
  // 至少要满足下列之一：
  //  ① 年份硬命中（且无歧义）  ② 标题完全相等或包含（且无歧义）
  const yearHit = yearHint && top.c.year === yearHint
  const titleStrong = top.titleKey && (top.titleKey === fileKey || top.titleKey.includes(fileKey) || fileKey.includes(top.titleKey))
  // 歧义保护：第二名分数≥第一名 80%，且第二名年份也命中 → 拒绝
  const ambiguous = second && second.score >= top.score * 0.8 && second.c.year === yearHint && top.c.year === yearHint && second.c.tmdbId !== top.c.tmdbId
  if (!yearHit && !titleStrong) return null
  if (ambiguous) return null
  return { pick: top.c, reason: top.reason }
}

// ---------- 主流程 ----------
type Item = { id: string; title: string; searchQuery: string; platform: string; meta: any; fileTree: any }
async function processItem(it: Item) {
  const treeName: string = it.fileTree?.tree?.name || ''
  const treeYear = extractYearFromName(treeName)
  const titleNorm = uniq(it.title)
  const treeNorm = uniq(treeName)

  // B0 非影视
  const nonMedia = isLikelyNonMedia(it.fileTree)
  if (nonMedia.yes) {
    return {
      bucket: 'B0_clear', id: it.id,
      before: { title: it.title, tmdbId: it.meta?.tmdbId, year: it.meta?.year, titleOfMeta: it.meta?.title },
      after: { title: it.title, tmdbId: null, year: null, titleOfMeta: null },
      reason: `清空 tmdbMeta（${nonMedia.reason}）`
    }
  }
  // B1 合集
  const multi = isMultiOrCollection(treeName)
  if (multi.yes) {
    return {
      bucket: 'B1_skip', id: it.id,
      before: { title: it.title, tmdbId: it.meta?.tmdbId, year: it.meta?.year, titleOfMeta: it.meta?.title },
      after: null,
      reason: `合集不绑：${multi.reason}（${treeName}）`
    }
  }
  // B3 标题一致 + 年份对得上 → 保留
  if (titleNorm === treeNorm || uniq(cleanSearchTitle(treeName)) === titleNorm) {
    if (!treeYear || Number(it.meta?.year) === treeYear) {
      return { bucket: 'B3_keep', id: it.id, before: null, after: null, reason: '标题与真身一致' }
    }
  }
  // B2 重绑候选：年份对得上 / 影视类
  const candidates = [
    cleanSearchTitle(treeName),
    it.searchQuery && it.searchQuery !== it.title ? it.searchQuery : '',
    it.title
  ].filter(Boolean).filter((q, i, a) => a.indexOf(q) === i)

  for (const q of candidates) {
    // 决定类型
    const isTv = /S\d{1,2}|E\d{1,2}|全\s*\d+\s*集|第\s*\d+\s*集|ep\d+|TV\s*Series|\(TV\)|\(Series\)/i.test(treeName)
    const type: 'movie' | 'tv' = isTv ? 'tv' : 'movie'
    const cands = await searchTmdb(q, type)
    if (!cands.length) continue
    const picked = pickBest(cands, treeName, treeYear)
    if (picked && picked.pick.tmdbId !== it.meta?.tmdbId) {
      return {
        bucket: 'B2_rebind', id: it.id,
        before: { title: it.title, tmdbId: it.meta?.tmdbId, year: it.meta?.year, titleOfMeta: it.meta?.title },
        after: {
          title: picked.pick.title,
          year: picked.pick.year,
          tmdbId: picked.pick.tmdbId,
          mediaType: picked.pick.mediaType || type,
          query: q,
          scoreReason: picked.reason
        },
        reason: `原 title="${it.title}" 不符真身（${treeName}），候选 ${q} 命中 #${picked.pick.tmdbId}`
      }
    }
  }

  // B4 unmatched
  return {
    bucket: 'B4_unmatched', id: it.id,
    before: { title: it.title, tmdbId: it.meta?.tmdbId, year: it.meta?.year, titleOfMeta: it.meta?.title },
    after: null,
    reason: `真身（${treeName}）搜不到 / 多候选歧义 / 年份不匹配`
  }
}

async function main() {
  const pool: Item[] = JSON.parse(fs.readFileSync(POOL, 'utf8'))
  console.log(`载入 ${pool.length} 条；开始分桶 + 重绑建议…\n`)
  const results: any[] = []
  for (let i = 0; i < pool.length; i++) {
    const it = pool[i]
    process.stdout.write(`[${i + 1}/${pool.length}] ${it.id.slice(0, 8)} ...\r`)
    try {
      const r = await processItem(it)
      results.push(r)
    } catch (e: any) {
      results.push({ bucket: 'ERR', id: it.id, reason: e?.message || String(e) })
    }
  }
  console.log()
  // 统计
  const stat: Record<string, number> = {}
  for (const r of results) stat[r.bucket] = (stat[r.bucket] || 0) + 1
  console.log('===== 分桶统计 =====')
  console.log(JSON.stringify(stat, null, 2))

  fs.writeFileSync(path.join(__dirname, 'corrections.json'), JSON.stringify(results, null, 2))
  console.log(`\n已写 corrections.json（${results.length} 条）`)

  // 我自己抽检：每桶随机 5 条打印对比
  console.log('\n===== 我自己抽检（每桶 5 条） =====')
  for (const b of ['B0_clear', 'B1_skip', 'B2_rebind', 'B3_keep', 'B4_unmatched']) {
    const slice = results.filter(r => r.bucket === b)
    if (!slice.length) continue
    const sample = slice.sort(() => Math.random() - 0.5).slice(0, Math.min(5, slice.length))
    console.log(`\n--- ${b} (${slice.length} 条) ---`)
    for (const s of sample) {
      console.log(JSON.stringify(s, null, 1))
    }
  }
}
main().catch(e => { console.error('❌', e?.message || e); process.exit(1) })
