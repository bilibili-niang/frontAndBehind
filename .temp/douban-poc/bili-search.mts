/**
 * Bilibili 影视库搜索 PoC（2026-10-03）
 * 链路：拿 buvid3 cookie → nav 接口拿 wbi key → wbi 签名搜索 media_ft（影视）/media_bangumi（番剧）
 * 签名算法：bilibili-API-collect 公开口径（img_key+sub_key 混淆表 → md5(query+mixin_key)）
 */
import { createHash } from 'node:crypto'

const MIXIN_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
  61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52
]

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

let cookieJar = ''

async function bootstrapCookie() {
  const res = await fetch('https://www.bilibili.com/', {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(12000)
  })
  const setCookies = res.headers.getSetCookie?.() ?? []
  const pairs = setCookies.map(c => c.split(';')[0]).filter(Boolean)
  cookieJar = pairs.join('; ')
  console.log('cookie:', cookieJar.slice(0, 80) || '(none)', '| status:', res.status)
}

async function getWbiKeys(): Promise<[string, string]> {
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { 'User-Agent': UA, Cookie: cookieJar, Referer: 'https://www.bilibili.com/' },
    signal: AbortSignal.timeout(12000)
  })
  const j = await res.json() as any
  const wbi = j?.data?.wbi_img ?? {}
  console.log('wbi keys:', !!wbi.img_url, !!wbi.sub_url, '| code:', j.code)
  const img = String(wbi.img_url ?? '').split('/').pop()?.split('.')[0] ?? ''
  const sub = String(wbi.sub_url ?? '').split('/').pop()?.split('.')[0] ?? ''
  return [img, sub]
}

function wbiSign(params: Record<string, string>, imgKey: string, subKey: string) {
  const mixin = (imgKey + subKey)
    .split('')
    .map((_, i) => (MIXIN_TAB[i] !== undefined ? (imgKey + subKey)[MIXIN_TAB[i]] : ''))
    .join('')
    .slice(0, 32)
  const full = {
    wts: String(Math.floor(Date.now() / 1000)),
    ...params
  }
  const sorted = Object.keys(full).sort()
    .map(k => `${k}=${String(full[k]).replace(/[!'()*]/g, '')}`)
    .join('&')
  const w_rid = createHash('md5').update(sorted + mixin).digest('hex')
  return { ...full, w_rid }
}

async function searchType(searchType: string, keyword: string, imgKey: string, subKey: string) {
  const signed = wbiSign(
    { search_type: searchType, keyword, page: '1' },
    imgKey,
    subKey
  )
  const qs = new URLSearchParams(signed)
  const res = await fetch(`https://api.bilibili.com/x/web-interface/wbi/search/type?${qs}`, {
    headers: {
      'User-Agent': UA,
      Cookie: cookieJar,
      Referer: 'https://www.bilibili.com/'
    },
    signal: AbortSignal.timeout(12000)
  })
  const text = await res.text()
  try {
    const j = JSON.parse(text) as any
    const results = (j.data?.result ?? j.data ?? []) as any[]
    if (!results.length) {
      console.log(`[${searchType}] code=${j.code} | data keys:`, Object.keys(j.data ?? {}), '| sample:', JSON.stringify(j.data).slice(0, 200))
    }
    console.log(`[${searchType}] code=${j.code} msg=${j.message ?? ''} | ${results.length} hits`)
    for (const r of results.slice(0, 4)) {
      const title = String(r.title ?? '').replace(/<[^>]+>/g, '')
      console.log('   ', title.slice(0, 40), '| 评分:', r.media_score?.score ?? '-', '|',
        r.season_id ? `season=${r.season_id}` : '', '|', String(r.cover ?? '').slice(0, 50))
    }
  } catch {
    console.log(`[${searchType}] 非JSON ${res.status}:`, text.slice(0, 150))
  }
}

const q = process.argv[2] ?? '乘风破浪的姐姐'
await bootstrapCookie()
const [imgKey, subKey] = await getWbiKeys()
if (imgKey && subKey) {
  await searchType('media_ft', q, imgKey, subKey)
  await searchType('media_bangumi', q, imgKey, subKey)
} else {
  console.log('wbi key 获取失败')
}
