/**
 * A/B 验证：多语种混排标题，整串查询 vs CJK 主体段查询的 TMDB 命中率（2026-12-07）
 * 只读：判定函数 import 源码，唯一变量是查询词提取方式。
 */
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
const tmdbClean = (raw: string) => stripReleaseNoise(raw).replace(/\s{2,}/g, ' ').trim()
/** CJK 主体段：清洗后词里最长的纯 CJK 连续段（≥2 字） */
function cjkSegment(q: string): string {
  const segs = String(q ?? '').match(/[\u4e00-\u9fff]{2,}/g) || []
  return segs.sort((a, b) => b.length - a.length)[0] || ''
}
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
  // 目标：清洗后是"中文 + 非中文混排"（含拉丁/假名/谚文/西里尔），且有可提取的 CJK 段
  const target = samples.filter(s => {
    if (!analyzeRecoverable(s.title).recoverable) return false
    const q = tmdbClean(cleanSearchQuery(s.title))
    const cjk = cjkSegment(q)
    return cjk && cjk.length < q.replace(/\s+/g, ' ').trim().length // 整串比 CJK 段长 = 有外文残留
  }).slice(0, 90)
  console.log('混排目标样本=', target.length)

  let fullHit = 0, cjkHit = 0, gain = 0, lose = 0
  const cases: string[] = []
  for (const s of target) {
    const full = tmdbClean(cleanSearchQuery(s.title))
    const cjk = cjkSegment(full)
    if (!cjk || cjk === full) continue
    const [fRes, cRes] = await Promise.all([search(full), search(cjk)])
    const fh = guard(full, fRes[0] || null), ch = guard(cjk, cRes[0] || null)
    if (fh) fullHit++; if (ch) cjkHit++
    if (!fh && ch) { gain++; cases.push('救回: ' + s.title.slice(0, 34) + ' | ' + full.slice(0, 18) + ' → ' + cjk) }
    if (fh && !ch) { lose++; cases.push('倒退: ' + s.title.slice(0, 34) + ' | ' + full.slice(0, 18) + ' → ' + cjk) }
    await new Promise(r => setTimeout(r, 60))
  }
  const n = target.length || 1
  console.log(JSON.stringify({ total: target.length, fullHit, cjkHit, gain, lose,
    fullRate: (fullHit/n*100).toFixed(1)+'%', cjkRate: (cjkHit/n*100).toFixed(1)+'%' }))
  for (const c of cases.slice(0, 30)) console.log(' -', c)
}
main().catch(e => console.error('FATAL', e))
