/**
 * 知乎探测二期（2026-09-08）：d_c0 专项 + 手机版变体
 *
 * 一期结论：首页不下发 d_c0；search_v3 无签名 400 {"HitLabels":null}；/search HTML 403
 * 二期验证：
 *   A. POST /udid（老方案，免登录拿 d_c0）
 *   B. 带 d_c0（若有）再打 search_v3
 *   C. 手机版 UA 首页 + search_v3（移动端有时豁免签名）
 *   D. api.zhihu.com 域名变体
 */

const UA_PC =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const UA_MOBILE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const QUERY = encodeURIComponent('流浪地球 网盘')
const baseHeaders = (ua: string, cookie = ''): Record<string, string> => ({
  'user-agent': ua,
  accept: 'application/json, text/plain, */*',
  'accept-language': 'zh-CN,zh;q=0.9',
  referer: `https://www.zhihu.com/search?q=${QUERY}`,
  ...(cookie ? { cookie } : {})
})

function cookiesOf(res: Response): { cookie: string; d_c0: string | null } {
  const raw: string[] =
    typeof (res.headers as any).getSetCookie === 'function' ? (res.headers as any).getSetCookie() : []
  const parts = raw.map((l) => l.split(';')[0]).filter((kv) => kv.includes('='))
  const dC0 = parts.find((kv) => kv.startsWith('d_c0='))?.slice(5) ?? null
  return { cookie: parts.join('; '), d_c0: dC0 }
}

async function hit(name: string, url: string, headers: Record<string, string>, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers, redirect: 'follow' })
  const body = await res.text()
  console.log(`\n===== ${name} =====`)
  console.log(`status: ${res.status}  ct: ${res.headers.get('content-type') || '-'}`)
  const { cookie, d_c0 } = cookiesOf(res)
  if (cookie) console.log(`set-cookie: ${cookie.slice(0, 160)}${d_c0 ? '  ★d_c0!' : ''}`)
  console.log(`body[${body.length}]: ${body.replace(/\s+/g, ' ').slice(0, 200)}`)
  return { res, body, cookie, d_c0 }
}

// A. /udid 拿 d_c0
const udid = await hit('A. POST /udid（PC UA）', 'https://www.zhihu.com/udid', baseHeaders(UA_PC), {
  method: 'POST',
  headers: {} as any
}).catch((e) => {
  console.log('A 失败:', e.message)
  return null
})

let dc0 = udid?.d_c0 ?? ''
let jar = udid?.cookie ?? ''

// A2. GET /udid 变体
if (!dc0) {
  const u2 = await hit('A2. GET /udid', 'https://www.zhihu.com/udid', baseHeaders(UA_PC))
  dc0 = u2.d_c0 ?? ''
  jar = u2.cookie || jar
}

// B. 带 d_c0 打 search_v3
if (dc0) {
  await hit(
    'B. search_v3 + d_c0',
    `https://www.zhihu.com/api/v4/search_v3?t=general&q=${QUERY}&correction=1&offset=0&limit=10&search_source=Normal`,
    baseHeaders(UA_PC, jar)
  )
} else {
  console.log('\nB 跳过：仍未拿到 d_c0')
}

// C. 手机版 UA 首页拿 cookie → search_v3
const mHome = await hit('C1. 手机版 UA 首页', 'https://www.zhihu.com/', {
  'user-agent': UA_MOBILE,
  accept: 'text/html',
  'accept-language': 'zh-CN,zh;q=0.9'
})
const mCookie = [mHome.cookie, dc0 ? `d_c0=${dc0}` : ''].filter(Boolean).join('; ')
await hit(
  'C2. 手机版 UA search_v3',
  `https://www.zhihu.com/api/v4/search_v3?t=general&q=${QUERY}&correction=1&offset=0&limit=10&search_source=Normal`,
  baseHeaders(UA_MOBILE, mCookie)
)

// D. api.zhihu.com 域名变体
await hit(
  'D. api.zhihu.com/search_v3',
  `https://api.zhihu.com/api/v4/search_v3?t=general&q=${QUERY}&correction=1&offset=0&limit=10&search_source=Normal`,
  baseHeaders(UA_MOBILE, mCookie)
)
