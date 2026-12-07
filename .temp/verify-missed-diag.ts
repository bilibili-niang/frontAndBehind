/** 诊断新清洗后仍未命中的样本：看 TMDB 返回候选 + 守卫判定理由 */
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
const tmdbCleanTitle = (raw: string) => stripReleaseNoise(raw).replace(/\s{2,}/g, ' ').trim()

const missed = [
  '普通人 Ordinary Person 2017 Viu -ZmWeb',
  '钢琴家 HDR 杜比视界',
  '看不见的城市 Cidade Invisível 第1季',
  '鸟女 Sisters in Arms 2017 0-CSWEB',
  '二流太傅之赤霄剑 er liu tai fu 2018 -AilMWeb',
  '9-nine- 支配者的王冠 9-nine- Ruler&#39;s Crown 第1季',
  '暂无出口 HDR',
  '星球大战3：绝地归来 Star Wars：Episode VI - Return of the Jedi 1983'
]

async function main() {
  const login = await api('/user/login', { method: 'POST', body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) })
  TOKEN = login?.data?.token || ''
  for (const raw of missed) {
    const q = tmdbCleanTitle(cleanSearchQuery(raw))
    const qc = cleanName(q)
    const [m, t] = await Promise.all([
      api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=movie&source=tmdb`),
      api(`/admin/share/meta-search?query=${encodeURIComponent(q)}&type=tv&source=tmdb`)
    ])
    const cands = [...(m?.data?.results || []), ...(t?.data?.results || [])].slice(0, 5)
    const judged = cands.map((c: any) => {
      const zh = cleanName(String(c.title || ''))
      const inc = Boolean(qc && zh && (qc.includes(zh) || zh.includes(qc)))
      return { title: c.title, year: c.year, inc, dice: dice(qc, zh).toFixed(2) }
    })
    console.log('\n原题:', raw)
    console.log('新词:', q, '| cleanName:', qc)
    console.log('候选:', JSON.stringify(judged))
  }
}
main().catch(e => console.error('FATAL', e))
