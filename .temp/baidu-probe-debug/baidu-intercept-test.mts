// 终极 A/B：在真实 baiduProbe 内部，把 verify 请求的 cookie 头去掉再发，看结果
import { createRequire } from 'node:module'
import path from 'node:path'
const { baiduProbe } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber.ts')

const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const code = '6666'

async function run(label: string, stripCookie: boolean) {
  const tracedFetch: typeof fetch = async (input: any, init: any) => {
    const u = typeof input === 'string' ? input : input.url
    if (stripCookie && u.includes('/share/verify') && init?.headers?.cookie) {
      const { cookie, Cookie, ...rest } = init.headers
      init = { ...init, headers: rest }
    }
    return fetch(input, init)
  }
  const out = await baiduProbe(url, { extractCode: code, fetchTree: true, budgetMs: 30000, maxDepth: 100, maxEntries: 2000, pageSize: 50, requestIntervalMs: 400, fetchImpl: tracedFetch })
  console.log(`${label}: ${out.reason.slice(0, 60)} 树=${out.tree ? '有' : '无'}`)
  await new Promise(r => setTimeout(r, 3000))
}
await run('A verify带cookie(现状)', false)
await run('B verify去掉cookie ', true)
