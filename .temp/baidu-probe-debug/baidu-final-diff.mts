// 终极 diff：同一进程内，新代码 verify（失败）与裸 verify（成功）逐字节对比
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
const { baiduProbe } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber.ts')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'
const surl = 'wr3iL2QfcrmV3cO_vP7diQ'

let verifyCount = 0
const tracedFetch: typeof fetch = async (input: any, init: any) => {
  const u = typeof input === 'string' ? input : input.url
  const res = await fetch(input, init)
  if (u.includes('/share/verify')) {
    const j = await res.clone().json().catch(() => null)
    console.log(`[新代码 verify #${++verifyCount}] errno=${j?.errno}`)
    console.log('  URL  =', u)
    console.log('  body =', JSON.stringify(init?.body))
    console.log('  hdrs =', JSON.stringify(init?.headers))
  }
  return res
}

const out = await baiduProbe(url, { extractCode: code, fetchTree: true, budgetMs: 30000, maxDepth: 100, maxEntries: 2000, pageSize: 50, requestIntervalMs: 400, fetchImpl: tracedFetch })
console.log('新代码最终:', out.reason)

await new Promise(r => setTimeout(r, 3000))
const ok = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
  method: 'POST',
  headers: { 'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', referer: `https://pan.baidu.com/s/1${surl}` },
  body: `pwd=${code}`,
}).then(r => r.json())
console.log('裸 fetch 对照 errno=', (ok as any).errno)
