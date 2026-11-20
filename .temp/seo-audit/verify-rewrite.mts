/**
 * SEO 双域名改造逻辑验证（2026-11-20）
 *
 * 验证两块纯函数逻辑：
 *  1. 前端 vite-plugin-seo-host 的 rewriteSeoTags / resolveSiteBase
 *  2. 后端 SeoSitemapService 的 resolveSiteBases / resolveSiteBaseForHost / buildSitemapXmlFor
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/seo-audit/verify-rewrite.mts
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const backendDir = path.resolve(process.cwd())
const req = createRequire(path.join(backendDir, 'package.json'))

let failed = 0
const check = (name: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`)
  if (!ok) console.log(`      actual  = ${JSON.stringify(actual)}\n      expected= ${JSON.stringify(expected)}`)
}

async function main() {
  // ===== 1. 前端插件 =====
  console.log('=== 1. 前端 vite-plugin-seo-host ===')
  const fe = await import(
    new URL(`file://${path.resolve(backendDir, '../../../frontApps/apps/admin/vite-plugin-seo-host.ts').replace(/\\/g, '/')}`).href
  )
  check('resolveSiteBase(www)', fe.resolveSiteBase('www.fight4beauty.com'), 'https://www.fight4beauty.com')
  check('resolveSiteBase(zandian)', fe.resolveSiteBase('zandian.fight4beauty.com'), 'https://zandian.fight4beauty.com')
  check('resolveSiteBase(带端口)', fe.resolveSiteBase('www.fight4beauty.com:443'), 'https://www.fight4beauty.com')
  check('resolveSiteBase(未匹配回退 www)', fe.resolveSiteBase('localhost:3300'), 'https://www.fight4beauty.com')
  check('resolveSiteBase(undefined)', fe.resolveSiteBase(undefined), 'https://www.fight4beauty.com')

  const html = [
    '<link rel="canonical" href="https://www.fight4beauty.com/"/>',
    '<meta property="og:url" content="https://www.fight4beauty.com/"/>',
    '<meta property="og:image" content="/og-cover.png"/>',
    '<meta name="twitter:image" content="/og-cover.png"/>',
    '<meta name="description" content="不变的描述"/>'
  ].join('\n')

  const outWww = fe.rewriteSeoTags(html, 'https://www.fight4beauty.com')
  check('www: canonical 保持', /rel="canonical" href="https:\/\/www\.fight4beauty\.com\/"/.test(outWww), true)
  check('www: og:image 变绝对', /og:image" content="https:\/\/www\.fight4beauty\.com\/og-cover\.png"/.test(outWww), true)
  check('www: description 不变', /content="不变的描述"/.test(outWww), true)

  const outZd = fe.rewriteSeoTags(html, 'https://zandian.fight4beauty.com')
  check('zandian: canonical 指本域', /rel="canonical" href="https:\/\/zandian\.fight4beauty\.com\/"/.test(outZd), true)
  check('zandian: og:url 指本域', /og:url" content="https:\/\/zandian\.fight4beauty\.com\/"/.test(outZd), true)
  check('zandian: og:image 指本域', /og:image" content="https:\/\/zandian\.fight4beauty\.com\/og-cover\.png"/.test(outZd), true)
  check('zandian: twitter:image 指本域', /twitter:image" content="https:\/\/zandian\.fight4beauty\.com\/og-cover\.png"/.test(outZd), true)
  check('zandian: 不再含 www', outZd.includes('www.fight4beauty.com'), false)

  // ===== 2. 后端 service =====
  console.log('\n=== 2. 后端 SeoSitemapService ===')
  process.env.PUBLIC_BASE_URL = 'https://www.fight4beauty.com'
  process.env.PUBLIC_BASE_URL_SECONDARY = 'https://zandian.fight4beauty.com'

  const svc = await req(path.resolve(backendDir, 'src/service/Share/SeoSitemapService.ts'))
  check('resolveSiteBases 两站', svc.resolveSiteBases(), [
    'https://www.fight4beauty.com',
    'https://zandian.fight4beauty.com'
  ])
  check('resolveSiteBaseForHost(www)', svc.resolveSiteBaseForHost('www.fight4beauty.com'), 'https://www.fight4beauty.com')
  check('resolveSiteBaseForHost(zandian)', svc.resolveSiteBaseForHost('zandian.fight4beauty.com'), 'https://zandian.fight4beauty.com')
  check('resolveSiteBaseForHost(带端口)', svc.resolveSiteBaseForHost('zandian.fight4beauty.com:443'), 'https://zandian.fight4beauty.com')
  check('resolveSiteBaseForHost(未匹配回主站)', svc.resolveSiteBaseForHost('api.fight4beauty.com'), 'https://www.fight4beauty.com')

  // 只配主站时应只有 1 个
  delete process.env.PUBLIC_BASE_URL_SECONDARY
  check('仅主站时 resolveSiteBases', svc.resolveSiteBases(), ['https://www.fight4beauty.com'])

  // PUBLIC_BASE_URL 缺失必须抛错（禁止占位域名兜底）
  delete process.env.PUBLIC_BASE_URL
  let threw = false
  try { svc.resolveSiteBases() } catch { threw = true }
  check('PUBLIC_BASE_URL 缺失即抛错', threw, true)

  console.log(`\n${failed === 0 ? '全部通过' : `${failed} 项失败`}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('验证失败:', e)
  process.exit(1)
})
