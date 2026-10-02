/**
 * 豆瓣接口多口径 PoC：轮换 apikey / rexxar / web j-search（2026-10-03）
 */
import { createHmac } from 'node:crypto'

const KEYS = [
  { apikey: '0ac44ae016490db2204ce0a042fa29e5', secret: 'bf7dddc7c9cfe6f7' },
  { apikey: '054022eaeae0b00e0fc068c0c0a2102a', secret: 'bf7dddc7c9cfe6f7' },
  { apikey: '26499cd8353e1b4d1e27f39a88440566', secret: 'd10b2ada31312fb3cd775dac9cdf4d' }
]

function sign(secret: string, method: string, path: string, params: Record<string, string>): string {
  const sorted = Object.keys(params)
    .sort()
    .map(k => `${k}=${encodeURIComponent(params[k])}`)
    .join('&')
  const raw = `${method}%${encodeURIComponent(path)}%${encodeURIComponent(sorted)}`
  return createHmac('sha1', secret).update(raw).digest('base64')
}

const UA_MICRO = 'MicroMessenger/6.7.2.1340(0x26070233) X5/4475 NetType/WIFI Language/zh_CN'
const UA_DOUBAN = 'api-client/1 com.douban.frodo/7.22.0(230) Android/23 product/perf/0 vendor/Xiaomi model/MIX 2S brand/Android 8.1.0 model/MIX 2S screen/1080x2030_440 network/wifi platform/android Pad/None'

async function tryFrodo(host: string, keyIdx: number, path: string, q: string) {
  const { apikey, secret } = KEYS[keyIdx]
  const params: Record<string, string> = { apikey, q, count: '3' }
  const query = new URLSearchParams({ ...params, _sig: sign(secret, 'GET', path, params) })
  try {
    const res = await fetch(`https://${host}/api/v2${path}?${query}`, {
      headers: { 'User-Agent': UA_DOUBAN, Referer: `https://${host}/` },
      signal: AbortSignal.timeout(12000)
    })
    const text = await res.text()
    let msg = text.slice(0, 120)
    try {
      const j = JSON.parse(text)
      msg = j.msg ?? j.code ?? `${(j.items ?? j.subjects ?? []).length} hits, total=${j.total ?? '?'}`
    } catch { /* raw */ }
    console.log(`frodo ${host} key#${keyIdx} ${path} → ${res.status} | ${msg}`)
  } catch (e) {
    console.log(`frodo ${host} key#${keyIdx} ${path} → ERR ${(e as Error).message.slice(0, 80)}`)
  }
}

async function tryRexxar(q: string) {
  try {
    const res = await fetch(`https://m.douban.com/rexxar/api/v2/search?q=${encodeURIComponent(q)}&type=movies&count=3`, {
      headers: {
        'User-Agent': UA_MICRO,
        Referer: 'https://m.douban.com/movie/'
      },
      signal: AbortSignal.timeout(12000)
    })
    const text = await res.text()
    let msg = text.slice(0, 120)
    try {
      const j = JSON.parse(text)
      const items = (j.items ?? j.subjects ?? []) as any[]
      msg = `${items.length} hits, total=${j.total ?? '?'}`
      for (const it of items.slice(0, 3)) {
        const t = it.target ?? it
        console.log('   rexxar:', t.title ?? '?', '|', t.year ?? '', '| id:', t.id ?? t.uri ?? '')
      }
    } catch { /* raw */ }
    console.log(`rexxar → ${res.status} | ${msg}`)
  } catch (e) {
    console.log(`rexxar → ERR ${(e as Error).message.slice(0, 80)}`)
  }
}

const q = process.argv[2] ?? '乘风破浪的姐姐'
for (let i = 0; i < KEYS.length; i++) {
  await tryFrodo('frodo.douban.com', i, '/search/movie', q)
}
await tryFrodo('m.douban.com', 0, '/search/movie', q)
await tryRexxar(q)
