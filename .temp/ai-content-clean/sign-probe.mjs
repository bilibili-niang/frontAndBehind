/**
 * 反代签名探针（§5.4 部署后调试用）：手动按 proxySigner 同款算法签名，
 * 直打三个反代域名，打印真实状态码与响应体头部——定位 401/500 归因。
 * 用法：node sign-probe.mjs（无需 DB，密钥从 argv 或内置常量读）
 */
import { createHmac } from 'node:crypto'

const SECRET = process.argv[2] || '6b66817f17d0908726241d4ff28a2d5f06abb37fc5bb301899d0347a5edfb440'

const sortedQuery = (sp) =>
  Array.from(sp.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')

async function probe(name, urlStr, extraHeaders = {}) {
  const url = new URL(urlStr)
  const ts = Date.now()
  const sig = createHmac('sha256', SECRET)
    .update(`GET|${url.pathname}|${sortedQuery(url.searchParams)}|${ts}`)
    .digest('hex')
  try {
    const res = await fetch(url, {
      headers: { 'X-Proxy-Timestamp': String(ts), 'X-Proxy-Signature': sig, ...extraHeaders },
      signal: AbortSignal.timeout(15000)
    })
    const body = await res.text()
    console.log(`[${name}] HTTP ${res.status} | ${body.slice(0, 220).replace(/\n/g, ' ')}`)
  } catch (e) {
    console.log(`[${name}] FETCH FAIL: ${e.message}`)
  }
}

// §5.3 A/B：key 加 HTTP referrers 限制后——带 Referer 应 200，不带应 403
await probe('gbooks+referer', 'https://gbooks.fight4beauty.com/books/v1/volumes?q=test&maxResults=3&printType=books&key=AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90', { Referer: 'https://gbooks.fight4beauty.com/' })
await probe('gbooks-no-referer', 'https://gbooks.fight4beauty.com/books/v1/volumes?q=test&maxResults=3&printType=books&key=AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90')
await probe('rawg', 'https://rawg.fight4beauty.com/api/games?search=elden%20ring&key=a7a9f048f544432895472a95bd6f7b70')
await probe('bgm', 'https://bgm.fight4beauty.com/v0/subjects/1')
