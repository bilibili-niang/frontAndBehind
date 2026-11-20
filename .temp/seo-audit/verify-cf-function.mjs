/**
 * 验证 CF Pages Function 的改写逻辑（2026-11-20）
 *
 * 目的：在 Node 里跑 functions/_middleware.js 的 onRequest，
 * 模拟 zandian / www / localhost 三个 Host，确认 HTML 被正确改写。
 * （CF Pages 真机效果需部署后线上验证，这里先兜逻辑）
 *
 * 用法：node .temp/seo-audit/verify-cf-function.mjs
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(process.cwd())
const mod = await import(pathToFileURL(path.join(root, 'functions/_middleware.js')).href)

let failed = 0
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`)
  if (!ok) console.log(`      actual  = ${JSON.stringify(actual)}\n      expected= ${JSON.stringify(expected)}`)
}

const SAMPLE_HTML = `<!doctype html>
<html lang="zh-cn">
<head>
    <meta charset="UTF-8"/>
    <link rel="canonical" href="https://www.fight4beauty.com/"/>
    <meta property="og:url" content="https://www.fight4beauty.com/"/>
    <meta property="og:image" content="/og-cover.png"/>
    <meta name="twitter:image" content="/og-cover.png"/>
    <meta name="description" content="不变的描述"/>
    <title>攒点工具 | 资源分享社区</title>
</head>
<body><div id="app"></div></body>
</html>`

/** 模拟 CF Pages Function 调用（Node 的 Request 不允许设 host 头，故直接注入 headers） */
async function run(host, path = '/') {
  const request = new Request(`https://${host}${path}`, {
    method: 'GET',
    headers: { host }
  })
  const upstream = new Response(SAMPLE_HTML, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' }
  })
  const res = await mod.onRequest({ request, next: async () => upstream })
  return { text: await res.text(), headers: res.headers, status: res.status }
}

async function main() {
  console.log('=== CF Pages Function 逻辑验证 ===\n')

  const zd = await run('zandian.fight4beauty.com')
  check('zandian: canonical 指本域', /rel="canonical" href="https:\/\/zandian\.fight4beauty\.com\/"/.test(zd.text), true)
  check('zandian: og:url 指本域', /og:url" content="https:\/\/zandian\.fight4beauty\.com\/"/.test(zd.text), true)
  check('zandian: og:image 指本域', /og:image" content="https:\/\/zandian\.fight4beauty\.com\/og-cover\.png"/.test(zd.text), true)
  check('zandian: twitter:image 指本域', /twitter:image" content="https:\/\/zandian\.fight4beauty\.com\/og-cover\.png"/.test(zd.text), true)
  check('zandian: 不再含 www', zd.text.includes('www.fight4beauty.com'), false)
  check('zandian: description 不变', zd.text.includes('content="不变的描述"'), true)
  check('zandian: title 不变', zd.text.includes('<title>攒点工具 | 资源分享社区</title>'), true)
  check('zandian: cache-control no-store', zd.headers.get('cache-control'), 'no-store, must-revalidate')
  check('zandian: content-length 已移除', zd.headers.get('content-length'), null)
  check('zandian: content-type 保留', (zd.headers.get('content-type') || '').includes('text/html'), true)

  const www = await run('www.fight4beauty.com')
  check('www: canonical 保持 www', /rel="canonical" href="https:\/\/www\.fight4beauty\.com\/"/.test(www.text), true)
  check('www: og:image 变绝对', /og:image" content="https:\/\/www\.fight4beauty\.com\/og-cover\.png"/.test(www.text), true)

  const local = await run('localhost:3300')
  check('localhost: 回退 www', /rel="canonical" href="https:\/\/www\.fight4beauty\.com\/"/.test(local.text), true)

  // 非文档请求应原样透传
  const assetReq = new Request('https://zandian.fight4beauty.com/assets/index-abc.js')
  const assetUp = new Response('console.log(1)', { status: 200, headers: { 'content-type': 'text/javascript' } })
  const assetRes = await mod.onRequest({ request: assetReq, next: async () => assetUp })
  check('静态资源不改写', await assetRes.text(), 'console.log(1)')

  // 非 200 / 非 HTML 不碰
  const notFound = new Request('https://zandian.fight4beauty.com/api/nope')
  const nfUp = new Response('{"code":404}', { status: 404, headers: { 'content-type': 'application/json' } })
  const nfRes = await mod.onRequest({ request: notFound, next: async () => nfUp })
  check('JSON 404 原样', await nfRes.text(), '{"code":404}')
  check('JSON 404 状态保留', nfRes.status, 404)

  console.log(`\n${failed === 0 ? '全部通过' : `${failed} 项失败`}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('验证失败:', e)
  process.exit(1)
})
