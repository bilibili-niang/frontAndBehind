/**
 * A/B 隔离对比：同一批样本，旧 cleanSearchQuery vs 新 cleanSearchQuery
 * 旧版 = 新版之前的实现（不剥季词、词表无中文技术词）；新版 = import 源码
 * 判定/搜索完全一致，唯一变量是清洗函数。
 */
import { cleanSearchQuery as newClean } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle'
import { cleanName } from '../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { dice } from '../backend/apps/crossPlatformBackend/src/utils/textSimilarity'

const BASE = 'https://api.fight4beauty.com/api'
let TOKEN = ''
async function api(path: string, opts: RequestInit = {}) {
  const r = await fetch(BASE + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN, 'Blade-Auth': TOKEN, ...(opts.headers || {}) } })
  try { return await r.json() as any } catch { return { _http: r.status } }
}
// 旧版 cleanSearchQuery（补强前源码，逐字保留；仅用于 A/B 对比，非业务实现）
function decodeEntities(s: string): string {
  return s.replace(/&#(\d+);/g, (_m, n) => { const cp = Number(n); return cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : ' ' })
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => { const cp = parseInt(n, 16); return cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : ' ' })
    .replace(/&(?:amp|quot|lt|gt|nbsp|apos);/gi, ' ')
}
const TECH_RE = /(?:^|[\s._\-])(?:2160p|1080p|1080i|720p|480p|4k|8k|uhd|bd|blu-?ray|bluray|web-?dl|web-?rip|hdtv|dvdrip|remux|hevc|x26[45]|h\.?26[45]|avc|x264|ac3|aac|flac|dts|dd[257]\.?[01]?|hdr|dv|10bit|8bit|60fps|dc|uncut|extended|remastered|ma|novel|国语|中字|中英双字|简繁|繁体|简体|双语|音轨|字幕|官中|国语中字|高清|无水印|无台标|全集|完结|臻彩|国英|粤英|日英|imax|3d)(?=[\s._\-]|$)/gi
const SITE_RE = /[\w]*www\.[\w.]+|[\w]*66Ys\.Co|\[\w+-\w+\]|-{2,}.*$/g
const EXTRA_TECH_RE = /(?:^|[\s._\-])(?:atvp|ddp\s*5\s*[01]?|h\s*[26]\d{2})(?=[\s._\-]|$)/gi
const TAIL_SITE_RE = /(?:^|\s)\d*\s*[-–]\s*[A-Za-z][A-Za-z0-9]{2,}(?=\s|$)/g
function oldClean(raw: string): string {
  let t = decodeEntities(String(raw ?? ''))
  t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  t = t.replace(/\.(mp4|mkv|avi|rmvb|ts|wmv|flv|torrent|lnk|m2ts|iso)$/i, '')
  t = t.replace(TAIL_SITE_RE, ' ').replace(EXTRA_TECH_RE, ' ')
  let prev = ''
  while (prev !== t) { prev = t; t = t.replace(TECH_RE, ' ').replace(SITE_RE, ' '); t = t.replace(/\s+/g, ' ').trim() }
  t = t.replace(/(?:^|\s)(?:19|20)\d{2}(?=\s|$)/g, ' ')
  return t.replace(/\s+/g, ' ').trim()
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
  // 固定样本：标题带「第N季」或技术词的 notFound（两类补强的目标）
  const samples: any[] = []
  for (let page = 1; page <= 60; page++) {
    const d = await api(`/admin/share/items?current=${page}&size=20&matchStatus=notFound`)
    for (const r of (d?.data?.records || [])) if (r.kind === 'movie' || r.kind === 'tv') samples.push(r)
  }
  const target = samples.filter(s => /第\d+季|杜比视界|杜比全景声/.test(s.title)).slice(0, 80)
  console.log('目标样本=', target.length)
  let oldHit = 0, newHit = 0, gain = 0, lose = 0
  const cases: string[] = []
  for (const s of target) {
    const oq = tmdbClean(oldClean(s.title)), nq = tmdbClean(newClean(s.title))
    if (oq === nq) continue // 清洗结果相同的条目不参与对比
    const [o, n] = await Promise.all([search(oq), search(nq)])
    const oh = guard(oq, o[0] || null), nh = guard(nq, n[0] || null)
    if (oh) oldHit++; if (nh) newHit++
    if (!oh && nh) { gain++; cases.push('救回: ' + s.title.slice(0, 35) + ' | ' + oq.slice(0,20) + ' → ' + nq.slice(0,20)) }
    if (oh && !nh) { lose++; cases.push('倒退: ' + s.title.slice(0, 35) + ' | ' + oq.slice(0,20) + ' → ' + nq.slice(0,20)) }
    await new Promise(r => setTimeout(r, 70))
  }
  console.log(JSON.stringify({ oldHit, newHit, gain, lose }))
  for (const c of cases.slice(0, 25)) console.log(' -', c)
}
main().catch(e => console.error('FATAL', e))
