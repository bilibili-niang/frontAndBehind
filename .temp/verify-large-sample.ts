/** 扩大样本验证：multi 搜索 + 真实守卫，统计新旧命中率（只读） */
import { cleanSearchQuery } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle'
import { analyzeRecoverable } from '../backend/apps/crossPlatformBackend/src/service/Share/shared/recoverableNotFound'
import { cleanName } from '../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { dice } from '../backend/apps/crossPlatformBackend/src/utils/textSimilarity'

const BASE = 'https://api.fight4beauty.com/api'
let TOKEN = ''
async function api(path: string, opts: RequestInit = {}) {
  const r = await fetch(BASE + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN, 'Blade-Auth': TOKEN, ...(opts.headers || {}) } })
  try { return await r.json() as any } catch { return { _http: r.status } }
}
function stripReleaseNoise(raw: string): string {
  return String(raw ?? '').split('｜')[0].replace(/[[【(（]?\s*(4K|8K|2K|1080[Pp]|720[Pp]|2160[Pp]|60帧|蓝光|高清|超清|中字|双语|特效字幕?|无水印|完整版|全集|网盘)\s*[\]】)）]?/g, ' ')
}
const tmdbCleanTitle = (raw: string) => stripReleaseNoise(raw).replace(/\s{2,}/g, ' ').trim()
type Cand = { title?: string; name?: string; original_title?: string; original_name?: string; id?: number }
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
async function searchCand(q: string): Promise<Cand[]> {
  if (!q) return []
  try {
    const d = await api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=multi&source=tmdb`)
    return ((d?.data?.results || []).slice(0, 3)).map((x: any) => ({ id: x.externalId, title: x.title, original_title: x.originalTitle }))
  } catch { return [] }
}

async function main() {
  const login = await api('/user/login', { method: 'POST', body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) })
  TOKEN = login?.data?.token || ''
  console.log('登录 ok')

  // 大范围抽样：1~60 页，每页 20 条
  const samples: any[] = []
  for (let page = 1; page <= 60; page++) {
    const d = await api(`/admin/share/items?current=${page}&size=20&matchStatus=notFound`)
    for (const r of (d?.data?.records || [])) if (r.kind === 'movie' || r.kind === 'tv') samples.push(r)
  }
  const rec = samples.filter(s => analyzeRecoverable(s.title).recoverable).slice(0, 120)
  console.log('notFound 样本=', samples.length, '可恢复=', rec.length)

  // 可恢复样本跑（限速）
  let oldHit = 0, newHit = 0, onlyNew = 0, onlyOld = 0, both = 0
  const missNew: string[] = []
  for (const s of rec) {
    const newQ = tmdbCleanTitle(cleanSearchQuery(s.title))
    const oldQ = cleanName(s.title).trim()
    const [oRes, nRes] = await Promise.all([searchCand(oldQ), searchCand(newQ)])
    const oh = !!guardFirstHit(oldQ, oRes[0] || null)
    const nh = !!guardFirstHit(newQ, nRes[0] || null)
    if (oh) oldHit++; if (nh) newHit++
    if (oh && nh) both++; if (!oh && nh) onlyNew++; if (oh && !nh) onlyOld++
    if (!nh) missNew.push(s.title)
    await new Promise(r => setTimeout(r, 80))
  }
  const n = rec.length || 1
  console.log('\n=== 大样本结果 ===')
  console.log(JSON.stringify({ total: rec.length, oldHit, newHit, onlyNew, onlyOld, both,
    oldRate: (oldHit/n*100).toFixed(1)+'%', newRate: (newHit/n*100).toFixed(1)+'%', uplift: ((newHit-oldHit)/n*100).toFixed(1)+'个百分点' }))
  console.log('\n=== 新逻辑仍未命中（前 30）===')
  for (const t of missNew.slice(0, 30)) console.log(' -', t.slice(0, 60))
}
main().catch(e => console.error('FATAL', e))
