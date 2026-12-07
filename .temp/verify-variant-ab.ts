/**
 * 复验：真实 deriveTitleVariants 多变体（命中即停）vs 旧变体（无 CJK 兜底）
 * 判定函数 import 源码，唯一变量 = 变体队列是否含 CJK 段。只读。
 */
import { deriveTitleVariants, cjkPrimarySegment } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemService/ItemEnrichJob'
import { analyzeRecoverable } from '../backend/apps/crossPlatformBackend/src/service/Share/shared/recoverableNotFound'
import { cleanSearchQuery } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle'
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
const tmdbClean = (raw: string) => stripReleaseNoise(raw).replace(/\s{2,}/g, ' ').trim()
type Cand = { title?: string; original_title?: string }
function guard(q: string, item: Cand | null): boolean {
  if (!item) return false
  const a = cleanName(q); if (!a) return true
  const zh = cleanName(String(item.title || '')); const orig = cleanName(String(item.original_title || ''))
  const inc = (x: string, y: string) => Boolean(x && y && (x.includes(y) || y.includes(x)))
  return inc(a, zh) || inc(a, orig) || Math.max(zh ? dice(a, zh) : 0, orig ? dice(a, orig) : 0) >= 0.3
}
async function search(q: string): Promise<Cand[]> {
  if (!q) return []
  try { const d = await api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=multi&source=tmdb`)
    return ((d?.data?.results || []).slice(0, 3)).map((x: any) => ({ title: x.title, original_title: x.originalTitle }))
  } catch { return [] }
}
async function main() {
  const login = await api('/user/login', { method: 'POST', body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) })
  TOKEN = login?.data?.token || ''
  const samples: any[] = []
  for (let page = 1; page <= 70; page++) {
    const d = await api(`/admin/share/items?current=${page}&size=20&matchStatus=notFound`)
    for (const r of (d?.data?.records || [])) if (r.kind === 'movie' || r.kind === 'tv') samples.push(r)
  }
  const target = samples.filter(s => {
    if (!analyzeRecoverable(s.title).recoverable) return false
    const q = tmdbClean(cleanSearchQuery(s.title))
    return cjkPrimarySegment(q) && cjkPrimarySegment(q).length < q.replace(/\s+/g, ' ').trim().length
  }).slice(0, 90)
  console.log('混排目标样本=', target.length)

  let oldHit = 0, newHit = 0, gain = 0, lose = 0
  const cases: string[] = []
  for (const s of target) {
    const all = deriveTitleVariants(s.title)
    const cjk = cjkPrimarySegment(tmdbClean(cleanSearchQuery(s.title)))
    // 旧队列 = 新队列去掉 CJK 段
    const without = all.filter(v => v !== cjk)
    async function run(variants: string[]): Promise<boolean> {
      for (const v of variants) {
        const q = tmdbClean(v)
        const cands = await search(q)
        if (guard(q, cands[0] || null)) return true
      }
      return false
    }
    const oh = await run(without)
    const nh = await run(all)
    if (oh) oldHit++; if (nh) newHit++
    if (!oh && nh) { gain++; cases.push('救回: ' + s.title.slice(0, 36)) }
    if (oh && !nh) { lose++; cases.push('倒退: ' + s.title.slice(0, 36)) }
    await new Promise(r => setTimeout(r, 60))
  }
  const n = target.length || 1
  console.log(JSON.stringify({ total: target.length, oldHit, newHit, gain, lose,
    oldRate: (oldHit/n*100).toFixed(1)+'%', newRate: (newHit/n*100).toFixed(1)+'%' }))
  for (const c of cases.slice(0, 25)) console.log(' -', c)
}
main().catch(e => console.error('FATAL', e))
