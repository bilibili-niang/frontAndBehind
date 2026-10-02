/**
 * 豆瓣签名变体 + web j/search PoC（2026-10-03）
 */
import { createHmac } from 'node:crypto'

const APIKEY = '054022eaeae0b00e0fc068c0c0a2102a'
const SECRET = 'bf7dddc7c9cfe6f7'

const variants: Array<{ name: string; make: (method: string, path: string, params: Record<string, string>) => string }> = [
  {
    // v1：sorted 后逐键 encodeURIComponent，整体再 encodeURIComponent，% 连接
    name: 'v1-percent-encode',
    make: (method, path, params) => {
      const sorted = Object.keys(params).sort().map(k => `${k}=${encodeURIComponent(params[k])}`).join('&')
      return createHmac('sha1', SECRET).update(`${method}%${encodeURIComponent(path)}%${encodeURIComponent(sorted)}`).digest('base64')
    }
  },
  {
    // v2：& 连接不编码
    name: 'v2-amp-raw',
    make: (method, path, params) => {
      const sorted = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&')
      return createHmac('sha1', SECRET).update(`${method}&${path}&${sorted}`).digest('base64')
    }
  },
  {
    // v3：仅 path+sorted（无 method）
    name: 'v3-no-method',
    make: (_method, path, params) => {
      const sorted = Object.keys(params).sort().map(k => `${k}=${encodeURIComponent(params[k])}`).join('&')
      return createHmac('sha1', SECRET).update(`${path}${sorted}`).digest('base64')
    }
  }
]

async function tryVariant(v: typeof variants[number], q: string) {
  const path = '/search/movie'
  const params: Record<string, string> = { apikey: APIKEY, q, count: '3' }
  const query = new URLSearchParams({ ...params, _sig: v.make('GET', path, params) })
  try {
    const res = await fetch(`https://frodo.douban.com/api/v2${path}?${query}`, {
      headers: {
        'User-Agent': 'api-client/1 com.douban.frodo/7.22.0(230) Android/23 product/perf/0 vendor/Xiaomi model/MIX 2S brand/Android 8.1.0 model/MIX 2S screen/1080x2030_440 network/wifi platform/android Pad/None',
        Referer: 'https://frodo.douban.com/'
      },
      signal: AbortSignal.timeout(12000)
    })
    const text = await res.text()
    let msg = text.slice(0, 100)
    try {
      const j = JSON.parse(text)
      msg = j.msg ?? `${(j.items ?? j.subjects ?? []).length} hits`
    } catch { /* raw */ }
    console.log(`${v.name} → ${res.status} | ${msg}`)
  } catch (e) {
    console.log(`${v.name} → ERR ${(e as Error).message.slice(0, 60)}`)
  }
}

async function tryJSearch(q: string) {
  try {
    const res = await fetch(`https://www.douban.com/j/search?q=${encodeURIComponent(q)}&cat=1002`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        Referer: 'https://www.douban.com/search?'
      },
      signal: AbortSignal.timeout(12000)
    })
    const text = await res.text()
    try {
      const j = JSON.parse(text) as { items?: Array<{ title: string; url: string }> }
      console.log(`j/search → ${res.status} | ${j.items?.length ?? 0} hits`)
      for (const it of (j.items ?? []).slice(0, 3)) {
        console.log('   ', it.title.replace(/<[^>]+>/g, '').slice(0, 60), '|', it.url.slice(0, 70))
      }
    } catch {
      console.log(`j/search → ${res.status} | 非JSON: ${text.slice(0, 100)}`)
    }
  } catch (e) {
    console.log(`j/search → ERR ${(e as Error).message.slice(0, 60)}`)
  }
}

const q = process.argv[2] ?? '乘风破浪的姐姐'
for (const v of variants) await tryVariant(v, q)
await tryJSearch(q)
