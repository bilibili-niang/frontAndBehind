/**
 * 免费搜索源横向评测 Demo：UAPI（付费）之外的免费替代品可用性实测
 *
 * 候选源（全部免费、无需 apiKey）：
 *   1. Bing HTML 端点（项目现成 BingProvider；已知坑：中文多词查询 SERP 降级，只测纯片名）
 *   2. DuckDuckGo HTML 端点（项目现成 DuckDuckGoProvider；国内直连大概率不通，实测验证）
 *   3. 百度搜索爬页（demo 现写简易实现；国内最稳，反爬主要靠 cookie/验证码）
 *   4. 搜狗搜索爬页（demo 现写简易实现；备用国内源）
 *
 * 评测口径：每源 × 3 部测试片（已知 UAPI 能搜到资源的），统计 HTTP 成功率 / 结果页大小 /
 * extractPanLinks 提链数，横向对比。提链复用生产 panLinkExtractor，结论对管线直接有效。
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/free-search-demo/run-demo.mts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
require('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })

const { pathToFileURL } = require('node:url')
const { resolve, dirname } = require('node:path')

const fileUrl = (rel: string) =>
  pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), rel))

function fileURLToPath(u: string): string {
  const { fileURLToPath: f } = require('node:url')
  return f(u)
}

const { BingProvider } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/bingProvider.ts')
)
const { DuckDuckGoProvider } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/duckDuckGoProvider.ts')
)
const { extractPanLinks } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor.ts')
)
const { DESKTOP_UA } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/utils/httpFetch.ts')
)

const MOVIES = ['奥本海默', '钢铁侠3', '惊声尖笑6']
const TIMEOUT = 15_000

/** 通用 HTML 抓取 */
async function fetchHtml(url: string, headers: Record<string, string> = {}): Promise<{ ok: boolean; status: number; html: string }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': DESKTOP_UA, 'Accept-Language': 'zh-CN,zh;q=0.9', ...headers },
    signal: AbortSignal.timeout(TIMEOUT)
  })
  const html = await res.text()
  return { ok: res.ok, status: res.status, html }
}

/** 百度搜索爬页：wd= query；结果页 HTML 直接喂提链器（摘要区盘链可被正则命中） */
async function searchBaidu(query: string): Promise<string> {
  const { ok, status, html } = await fetchHtml(`https://www.baidu.com/s?wd=${encodeURIComponent(query)}&rn=20`, {
    Accept: 'text/html'
  })
  if (!ok) throw new Error(`HTTP ${status}`)
  return html
}

/** 搜狗搜索爬页：query= query */
async function searchSogou(query: string): Promise<string> {
  const { ok, status, html } = await fetchHtml(`https://www.sogou.com/web?query=${encodeURIComponent(query)}`)
  if (!ok) throw new Error(`HTTP ${status}`)
  return html
}

interface SourceResult {
  source: string
  movies: Array<{ title: string; ok: boolean; note: string; htmlSize: number; links: number; withCode: number }>
}

const results: SourceResult[] = []

// ---- 1. Bing（现成 provider；纯片名降级策略内置） ----
const bing = new BingProvider({ timeoutMs: TIMEOUT })
results.push({
  source: 'Bing HTML（纯片名）',
  movies: []
})
for (const title of MOVIES) {
  try {
    const page = await bing.search(title, 1, '网盘')
    const links = extractPanLinks(page.results as any)
    results[0].movies.push({
      title, ok: true, note: `结果 ${page.results.length} 条`,
      htmlSize: page.results.reduce((s: number, r: any) => s + (r.pageHtml?.length || 0), 0),
      links: links.length, withCode: links.filter(l => l.extractCode).length
    })
  } catch (e: any) {
    results[0].movies.push({ title, ok: false, note: String(e?.message || e).slice(0, 60), htmlSize: 0, links: 0, withCode: 0 })
  }
  await new Promise(r => setTimeout(r, 2000))
}

// ---- 2. DuckDuckGo（现成 provider；预期国内不通） ----
const ddg = new DuckDuckGoProvider({ timeoutMs: TIMEOUT })
results.push({ source: 'DuckDuckGo HTML', movies: [] })
for (const title of MOVIES) {
  try {
    const page = await ddg.search(`${title} 网盘`, 1)
    const links = extractPanLinks(page.results as any)
    results[1].movies.push({
      title, ok: true, note: `结果 ${page.results.length} 条`,
      htmlSize: page.results.reduce((s: number, r: any) => s + (r.pageHtml?.length || 0), 0),
      links: links.length, withCode: links.filter(l => l.extractCode).length
    })
  } catch (e: any) {
    results[1].movies.push({ title, ok: false, note: String(e?.message || e).slice(0, 60), htmlSize: 0, links: 0, withCode: 0 })
  }
  await new Promise(r => setTimeout(r, 2000))
}

// ---- 3. 百度爬页 ----
results.push({ source: '百度搜索爬页', movies: [] })
for (const title of MOVIES) {
  try {
    const html = await searchBaidu(`${title} 网盘`)
    const links = extractPanLinks([{ title, url: '', snippet: '', pageHtml: html } as any])
    results[2].movies.push({
      title, ok: true, note: `HTML ${(html.length / 1024).toFixed(0)}KB`,
      htmlSize: html.length, links: links.length, withCode: links.filter(l => l.extractCode).length
    })
  } catch (e: any) {
    results[2].movies.push({ title, ok: false, note: String(e?.message || e).slice(0, 60), htmlSize: 0, links: 0, withCode: 0 })
  }
  await new Promise(r => setTimeout(r, 2000))
}

// ---- 4. 搜狗爬页 ----
results.push({ source: '搜狗搜索爬页', movies: [] })
for (const title of MOVIES) {
  try {
    const html = await searchSogou(`${title} 网盘`)
    const links = extractPanLinks([{ title, url: '', snippet: '', pageHtml: html } as any])
    results[3].movies.push({
      title, ok: true, note: `HTML ${(html.length / 1024).toFixed(0)}KB`,
      htmlSize: html.length, links: links.length, withCode: links.filter(l => l.extractCode).length
    })
  } catch (e: any) {
    results[3].movies.push({ title, ok: false, note: String(e?.message || e).slice(0, 60), htmlSize: 0, links: 0, withCode: 0 })
  }
  await new Promise(r => setTimeout(r, 2000))
}

// ---- 百度样例细看（判断直链可用性） ----
console.log('\n【百度提链样例】')
try {
  const html = await searchBaidu('奥本海默 网盘')
  const links = extractPanLinks([{ title: '奥本海默', url: '', snippet: '', pageHtml: html } as any])
  for (const l of links.slice(0, 5)) {
    console.log(`  [${l.source}] ${l.url}${l.extractCode ? ` 码=${l.extractCode}` : ''}`)
  }
} catch {}

// ---- 汇总 ----
console.log('\n========== 免费搜索源横向评测 ==========')
for (const src of results) {
  const okCount = src.movies.filter(m => m.ok).length
  const totalLinks = src.movies.reduce((s, m) => s + m.links, 0)
  console.log(`\n【${src.source}】HTTP 成功 ${okCount}/${MOVIES.length}，提链合计 ${totalLinks} 条`)
  for (const m of src.movies) {
    console.log(`  ${m.ok ? '✅' : '❌'} ${m.title}: ${m.note}${m.ok ? `，提链 ${m.links}（带码 ${m.withCode}）` : ''}`)
  }
}
process.exit(0)
