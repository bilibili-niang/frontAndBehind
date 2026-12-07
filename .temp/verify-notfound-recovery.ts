/**
 * 验证存量 notFound 用新清洗逻辑是否真的能命中（2026-12-07）
 * 只读：不写任何库；调生产 admin 搜索接口拿候选，本地用项目真实纯函数复刻 enrichByTitle 判定。
 * 关键：cleanName/dice/cleanSearchQuery/analyzeRecoverable 全部 import 源码，绝不复刻（防口径漂移）。
 */
import { cleanSearchQuery } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle'
import { analyzeRecoverable } from '../backend/apps/crossPlatformBackend/src/service/Share/shared/recoverableNotFound'
import { cleanName } from '../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { dice } from '../backend/apps/crossPlatformBackend/src/utils/textSimilarity'

const BASE = 'https://api.fight4beauty.com/api'
let TOKEN = ''

async function api(path: string, opts: RequestInit = {}) {
  const r = await fetch(BASE + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN, 'Blade-Auth': TOKEN, ...(opts.headers || {}) }
  })
  try { return await r.json() as any } catch { return { _http: r.status } }
}

// ===== 仅复刻「编排逻辑」，所有判定函数用源码 import =====
// stripReleaseNoise: TmdbMetaService/index.ts:65（纯正则，直接复刻并注明来源）
function stripReleaseNoise(raw: string): string {
  return String(raw ?? '').split('｜')[0]
    .replace(/[[【(（]?\s*(4K|8K|2K|1080[Pp]|720[Pp]|2160[Pp]|60帧|蓝光|高清|超清|中字|双语|特效字幕?|无水印|完整版|全集|网盘)\s*[\]】)）]?/g, ' ')
}
function tmdbCleanTitle(raw: string): string {
  return stripReleaseNoise(raw).replace(/\s{2,}/g, ' ').trim()
}
// guardFirstHitByTitle: TmdbMetaService/index.ts:150（cleanName/dice 均为源码 import）
type Cand = { title?: string; name?: string; original_title?: string; original_name?: string; popularity?: number; id?: number }
function guardFirstHit(query: string, item: Cand | null): Cand | null {
  if (!item) return null
  const q = cleanName(query)
  if (!q) return item
  const zh = cleanName(String(item.title || item.name || ''))
  const orig = cleanName(String(item.original_title || item.original_name || ''))
  const includes = (a: string, b: string) => Boolean(a && b && (a.includes(b) || b.includes(a)))
  if (includes(q, zh) || includes(q, orig)) return item
  const bestDice = Math.max(zh ? dice(q, zh) : 0, orig ? dice(q, orig) : 0)
  return bestDice >= 0.3 ? item : null
}
function pickBest(movieResults: Cand[], tvResults: Cand[], query: string): Cand | null {
  const movieTop = guardFirstHit(query, movieResults?.[0] ?? null)
  const tvTop = guardFirstHit(query, tvResults?.[0] ?? null)
  if (movieTop && tvTop) return ((tvTop.popularity ?? 0) > (movieTop.popularity ?? 0)) ? tvTop : movieTop
  return movieTop || tvTop || null
}
// 旧查询词：弱清洗链路 normalizeWorkQueryTitle 核心（cleanName 直接送，模拟修复前）
function oldQuery(title: string): string {
  return cleanName(title).trim()
}

async function main() {
  const login = await api('/user/login', { method: 'POST', body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) })
  TOKEN = login?.data?.token || ''
  if (!TOKEN) { console.log('登录失败', JSON.stringify(login).slice(0, 200)); return }
  console.log('登录成功 token_len=', TOKEN.length)

  // 抽样 notFound（跨页）
  const samples: Array<{ id: string; title: string; kind: string; seasonNumber: number }> = []
  for (const page of [1, 3, 8, 15, 25, 40]) {
    const d = await api(`/admin/share/items?current=${page}&size=20&matchStatus=notFound`)
    for (const r of (d?.data?.records || [])) {
      if (r.kind === 'movie' || r.kind === 'tv') samples.push({ id: r.id, title: r.title, kind: r.kind, seasonNumber: r.seasonNumber || 0 })
    }
  }
  const recoverable = samples.filter(s => analyzeRecoverable(s.title).recoverable)
  console.log('抽样 notFound=', samples.length, '其中可恢复(标题带噪声)=', recoverable.length)

  // 逐条：旧词 vs 新词，调生产搜索，真实守卫判定
  let oldHit = 0, newHit = 0, bothHit = 0, onlyNewHit = 0, onlyOldHit = 0
  const details: any[] = []

  async function searchCand(q: string): Promise<{ movie: Cand[]; tv: Cand[] }> {
    if (!q) return { movie: [], tv: [] }
    try {
      const [m, t] = await Promise.all([
        api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=movie&source=tmdb`),
        api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=tv&source=tmdb`)
      ])
      return {
        movie: (m?.data?.results || []).map((x: any) => ({ id: x.externalId, title: x.title, original_title: x.originalTitle, popularity: Number(x.popularity) || 0 })),
        tv: (t?.data?.results || []).map((x: any) => ({ id: x.externalId, name: x.title, original_name: x.originalTitle, popularity: Number(x.popularity) || 0 }))
      }
    } catch { return { movie: [], tv: [] } }
  }

  // 分两组对比：A=可恢复样本（新修复目标），B=全部样本（含噪声-free，看整体）
  for (const s of recoverable) {
    const newQ = tmdbCleanTitle(cleanSearchQuery(s.title))
    const oldQ = oldQuery(s.title)
    const [oldRes, newRes] = await Promise.all([searchCand(oldQ), searchCand(newQ)])
    const oldBest = pickBest(oldRes.movie, oldRes.tv, oldQ)
    const newBest = pickBest(newRes.movie, newRes.tv, newQ)
    const oh = !!oldBest, nh = !!newBest
    if (oh) oldHit++; if (nh) newHit++
    if (oh && nh) bothHit++
    if (!oh && nh) onlyNewHit++
    if (oh && !nh) onlyOldHit++
    details.push({
      t: s.title.slice(0, 42),
      oq: oldQ.slice(0, 26), nq: newQ.slice(0, 26),
      O: oh ? String(oldBest?.title || oldBest?.name).slice(0, 20) : '-',
      N: nh ? String(newBest?.title || newBest?.name).slice(0, 20) : '-'
    })
    await new Promise(r => setTimeout(r, 120)) // 轻微限速，别打爆生产搜索源
  }

  console.log('\n=== 可恢复样本命中对比（实跑 ' + details.length + ' 条）===')
  console.log(JSON.stringify({ oldHit, newHit, onlyNewHit, onlyOldHit, bothHit,
    oldRate: (oldHit / details.length * 100).toFixed(1) + '%', newRate: (newHit / details.length * 100).toFixed(1) + '%' }))
  console.log('\n=== 明细 ===')
  for (const d of details) console.log(JSON.stringify(d))
}
main().catch(e => console.error('FATAL', e))
