/**
 * 豆瓣 Frodo API PoC：验证 HMAC-SHA1 签名 + 搜索端点可用性（2026-10-03）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/douban-poc/search.mts "乘风破浪的姐姐"
 * 签名口径（社区公开）：_sig = base64(hmac-sha1(secret, `${method}%${encodeURIComponent(path)}%${sortedQuery}`))
 */
import { createHmac } from 'node:crypto'

const APIKEY = '0ac44ae016490db2204ce0a042fa29e5'
const SECRET = 'bf7dddc7c9cfe6f7'

function sign(method: string, path: string, params: Record<string, string>): string {
  const sorted = Object.keys(params)
    .sort()
    .map(k => `${k}=${encodeURIComponent(params[k])}`)
    .join('&')
  const raw = `${method}%${encodeURIComponent(path)}%${encodeURIComponent(sorted)}`
  return createHmac('sha1', SECRET).update(raw).digest('base64')
}

async function frodoGet(path: string, params: Record<string, string> = {}) {
  const search = {
    apikey: APIKEY,
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
  }
  const query = new URLSearchParams({ ...search, _sig: sign('GET', path, search) })
  const url = `https://frodo.douban.com/api/v2${path}?${query}`
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'MicroMessenger/6.7.2.1340(0x26070233) X5/4475 NetType/WIFI Language/zh_CN',
      Referer: 'https://servicer-wechat.douban.com/'
    }
  })
  const text = await res.text()
  try {
    return { status: res.status, json: JSON.parse(text) as any }
  } catch {
    return { status: res.status, json: { raw: text.slice(0, 300) } }
  }
}

const keyword = process.argv[2] ?? '乘风破浪的姐姐'
const search = await frodoGet('/search/movie', { q: keyword, count: '5' })
console.log('search status:', search.status)
const items = (search.json?.items ?? []) as any[]
console.log('结果数:', items.length, '| total:', search.json?.total)
for (const it of items.slice(0, 5)) {
  const target = it.target ?? {}
  console.log('-', target.title ?? it.target_type, '|', target.year ?? '', '|', it.target_type, '| id:', target.id ?? it.target_id,
    '| 评分:', target.rating?.value ?? target.rating ?? '-', '| 封面:', (target.cover_url ?? target.cover ?? '').slice(0, 60))
}
if (!items.length) console.log('原始响应:', JSON.stringify(search.json).slice(0, 500))
