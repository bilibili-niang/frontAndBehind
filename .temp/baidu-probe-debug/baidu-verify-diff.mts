// 精确 diff：裸 fetch 成功 vs 新代码失败，verify 请求逐字段对比
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
const { baiduProbe } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber.ts')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'

let captured: any = null
const tracedFetch: typeof fetch = async (input: any, init: any) => {
  const u = typeof input === 'string' ? input : input.url
  if (u.includes('/share/verify')) {
    captured = {
      url: u,
      method: init?.method,
      headers: init?.headers,
      body: init?.body,
    }
  }
  return fetch(input, init)
}

await baiduProbe(url, { extractCode: code, fetchTree: true, budgetMs: 30000, maxDepth: 100, maxEntries: 2000, pageSize: 50, requestIntervalMs: 400, fetchImpl: tracedFetch })
console.log('=== 新代码实际发出的 verify ===')
console.log('URL :', captured.url)
console.log('body:', JSON.stringify(captured.body))
console.log('hdrs:', JSON.stringify(captured.headers, null, 1).slice(0, 600))

await new Promise(r => setTimeout(r, 3000))
// 对照：裸 fetch 已知成功形态
const ok = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}` },
  body: `pwd=${code}`,
}).then(r => r.json())
console.log('\n=== 裸 fetch 对照 ===')
console.log('errno=', (ok as any).errno)
