/**
 * B 站匿名搜索风控绕过尝试（2026-10-03）：
 * 1) finger/spi 匿名补全 buvid4/buvid3 → 完整设备指纹
 * 2) 同一 cookie 热身后二次搜索
 * 3) 备选：search/all/v2 综合接口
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

const setFrom = (res: Response) => {
  const setCookies = res.headers.getSetCookie?.() ?? []
  const fresh = setCookies.map(c => c.split(';')[0]).filter(Boolean)
  const map = new Map(cookieJar.split('; ').filter(Boolean).map(p => [p.split('=')[0], p]))
  for (const p of fresh) map.set(p.split('=')[0], p)
  cookieJar = [...map.values()].join('; ')
}

async function bootstrap() {
  const home = await fetch('https://www.bilibili.com/', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })
  setFrom(home)
  // 指纹接口：匿名补全 buvid3/buvid4（bilibili-API-collect 公开）
  const spi = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
    headers: { 'User-Agent': UA, Cookie: cookieJar, Referer: 'https://www.bilibili.com/' },
    signal: AbortSignal.timeout(12000)
  })
  setFrom(spi)
  const spiJson = await spi.json() as any
  console.log('spi code:', spiJson.code, '| buvid4:', !!(spiJson.data?.b_4), '| cookie 现在:', cookieJar.split(';').map(s => s.split('=')[0]).join(','))
}

function wbiSign(params: Record<string, string>, imgKey: string, subKey: string) {
  const mixin = (imgKey + subKey)
    .split('')
    .map((_, i) => (MIXIN_TAB[i] !== undefined ? (imgKey + subKey)[MIXIN_TAB[i]] : ''))
    .join('')
    .slice(0, 32)
  const full = { wts: String(Math.floor(Date.now() / 1000)), ...params }
  const sorted = Object.keys(full).sort()
    .map(k => `${k}=${String(full[k]).replace(/[!'()*]/g, '')}`)
    .join('&')
  return { ...full, w_rid: createHash('md5').update(sorted + mixin).digest('hex') }
}

async function getWbiKeys(): Promise<[string, string]> {
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { 'User-Agent': UA, Cookie: cookieJar, Referer: 'https://www.bilibili.com/' },
    signal: AbortSignal.timeout(12000)
  })
  setFrom(res)
  const j = await res.json() as any
  const img = String(j?.data?.wbi_img?.img_url ?? '').split('/').pop()?.split('.')[0] ?? ''
  const sub = String(j?.data?.wbi_img?.sub_url ?? '').split('/').pop()?.split('.')[0] ?? ''
  return [img, sub]
}

async function search(searchType: string, keyword: string, imgKey: string, subKey: string, label: string) {
  const signed = wbiSign({ search_type: searchType, keyword, page: '1' }, imgKey, subKey)
  const qs = new URLSearchParams(signed)
  const res = await fetch(`https://api.bilibili.com/x/web-interface/wbi/search/type?${qs}`, {
    headers: { 'User-Agent': UA, Cookie: cookieJar, Referer: 'https://www.bilibili.com/' },
    signal: AbortSignal.timeout(12000)
  })
  setFrom(res)
  const j = await res.json() as any
  const results = (j.data?.result ?? []) as any[]
  const voucher = j.data?.v_voucher ? 'v_voucher风控' : 'ok'
  console.log(`[${label}] code=${j.code} ${voucher} | ${results.length} hits`)
  for (const r of results.slice(0, 3)) {
    console.log('   ', String(r.title ?? '').replace(/<[^>]+>/g, '').slice(0, 40), '| 评分:', r.media_score?.score ?? '-')
  }
  return results.length
}

const q = process.argv[2] ?? '三体'
await bootstrap()
const [imgKey, subKey] = await getWbiKeys()
// 第一次搜索（若风控，热身后再试第二次）
let n = await search('media_ft', q, imgKey, subKey, 'ft#1')
if (!n) {
  await new Promise(r => setTimeout(r, 1500))
  n = await search('media_ft', q, imgKey, subKey, 'ft#2-热身重试')
}
if (!n) await search('media_bangumi', q, imgKey, subKey, 'bangumi')
