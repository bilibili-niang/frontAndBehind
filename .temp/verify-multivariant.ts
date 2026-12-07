/** 模拟真实 enrichOne：逐变体重试，命中即停。对比单变体命中率 */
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
type Cand = { title?: string; original_title?: string; id?: number }
function guardFirstHit(query: string, item: Cand | null): Cand | null {
  if (!item) return null
  const q = cleanName(query); if (!q) return item
  const zh = cleanName(String(item.title || ''))
  const orig = cleanName(String(item.original_title || ''))
  const inc = (a: string, b: string) => Boolean(a && b && (a.includes(b) || b.includes(a)))
  if (inc(q, zh) || inc(q, orig)) return item
  return Math.max(zh ? dice(q, zh) : 0, orig ? dice(q, orig) : 0) >= 0.3 ? item : null
}
function deriveTitleVariants(title: string): string[] {
  const cleaned = cleanSearchQuery(title)
  const variants = cleaned && cleaned !== title.trim() ? [cleaned, title] : [title]
  const t = title.trim()
  const stripped = t
    .replace(/\s*(第[0-9一二三四五六七八九十]{1,3}\s*[-~—至]\s*[0-9一二三四五六七八九十]{1,3})?[季部]\s*(完结|全[0-9一二三四五六七八九十]{1,4})?$/g, '')
    .replace(/\s*[Ss]\d{1,2}\s*([-—~至]\s*[Ee]?\d{1,3})?\s*$/g, '')
    .replace(/\s*\d{1,4}\s*[-~—至]\s*\d{1,4}$/g, '')
    .replace(/\s*[+＋].*$/g, '').replace(/\s*(系列|合集|大全|精选)$/g, '')
    .replace(/\s{2,}/g, ' ').trim()
  if (stripped.length >= 2 && stripped !== t) variants.push(stripped)
  return variants
}
async function search(q: string): Promise<Cand[]> {
  if (!q) return []
  try { const d = await api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=multi&source=tmdb`)
    return ((d?.data?.results || []).slice(0, 3)).map((x: any) => ({ id: x.externalId, title: x.title, original_title: x.originalTitle }))
  } catch { return [] }
}
async function main() {
  const login = await api('/user/login', { method: 'POST', body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) })
  TOKEN = login?.data?.token || ''
  const samples: any[] = []
  for (let page = 1; page <= 60; page++) {
    const d = await api(`/admin/share/items?current=${page}&size=20&matchStatus=notFound`)
    for (const r of (d?.data?.records || [])) if (r.kind === 'movie' || r.kind === 'tv') samples.push(r)
  }
  const rec = samples.filter(s => analyzeRecoverable(s.title).recoverable).slice(0, 120)
  let firstHit = 0, multiHit = 0, rescuedByVariant = 0
  const variantRescues: string[] = []
  for (const s of rec) {
    const variants = deriveTitleVariants(s.title)
    let hit = false
    for (let i = 0; i < variants.length; i++) {
      // enrichByTitle 内部还会再过一遍 tmdbCleanTitle
      const q = tmdbCleanTitle(variants[i])
      const cands = await search(q)
      const best = guardFirstHit(q, cands[0] || null)
      if (best) { if (i === 0) firstHit++; else { multiHit++; rescuedByVariant++; variantRescues.push(s.title + ' ← ' + variants[i]) } hit = true; break }
    }
    await new Promise(r => setTimeout(r, 60))
  }
  const n = rec.length || 1
  console.log(JSON.stringify({ total: rec.length, firstVariantHit: firstHit, extraByLaterVariants: multiHit,
    totalHit: firstHit + multiHit, firstRate: (firstHit/n*100).toFixed(1)+'%', totalRate: ((firstHit+multiHit)/n*100).toFixed(1)+'%' }, null, 2))
  console.log('\n被后续变体救回的:')
  for (const r of variantRescues) console.log(' -', r.slice(0, 80))
}
main().catch(e => console.error('FATAL', e))
