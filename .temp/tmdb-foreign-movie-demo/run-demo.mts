/**
 * Demo：TMDB 国外热门影片目录 → UAPI 聚合搜索 → 网盘链接提取，验证「目录驱动批量收录」可行性
 *
 * 流程：
 *   1. cron_config 读 tmdb_config.accessToken → /discover/movie 按全球热度拉 N 部片名（zh-CN 标题）
 *   2. cron_config 读 UAPI 配置（pan_crawl_search_providers）→ UapiProvider 逐片搜索「片名 网盘」
 *   3. extractPanLinks 提链 → 统计命中率/链接数/平台分布/提码率 + 样例输出
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tmdb-foreign-movie-demo/run-demo.mts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
require('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })

const fileUrl = (rel: string) =>
  require('node:url').pathToFileURL(require('node:path').resolve(import.meta.dirname ?? '.', rel))

// ---- app 模块（复用生产同款实现，保证 demo 结论对管线有效） ----
const { UapiProvider } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider.ts')
)
const { providerConfigService } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/providerConfigService.ts')
)
const { extractPanLinks, getPanPlatform } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor.ts')
)
const seq = (await import(fileUrl('../../backend/apps/crossPlatformBackend/src/config/db.ts'))).default

const SAMPLE_SIZE = Number(process.argv[2] || 15)
const TMDB_PAGE = Number(process.argv[3] || 1)
const SUFFIX = '网盘'

// ---- 1. 读配置 ----
const provider = await providerConfigService.getDefaultProvider()
const apiKey = provider?.type === 'uapi' ? provider.config?.apiKey : undefined
if (!apiKey) {
  console.error(`[abort] 默认搜索 provider 不是 uapi 或缺 apiKey（type=${provider?.type}, config keys=${Object.keys(provider?.config || {})}）`)
  process.exit(1)
}
console.log(`[config] UAPI provider: ${provider!.name} (${provider!.id})`)

const uapi = new UapiProvider({ apiKey })

// TMDB 走 TmdbMetaService.tmdbGet（fixedIp DNS 污染 workaround 已内建，凭据 cron_config tmdb_config）
const { tmdbMetaService } = await import(
  fileUrl('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts')
)

// ---- 2. TMDB 拉全球热门影片（zh-CN 标题；不限制语言=全球，含欧美日韩） ----
let movies: Array<{ title: string; year: number | null; popularity: number }>
try {
  const json = await tmdbMetaService.tmdbGet('/3/discover/movie', {
    sort_by: 'popularity.desc',
    language: 'zh-CN',
    include_adult: 'false',
    page: String(TMDB_PAGE)
  })
  movies = (json?.results ?? [])
    .filter((m: any) => m.title)
    .slice(0, SAMPLE_SIZE)
    .map((m: any) => ({
      title: m.title as string,
      year: m.release_date ? Number(String(m.release_date).slice(0, 4)) : null,
      popularity: m.popularity as number
    }))
  console.log(`[tmdb] 拉到 ${movies.length} 部全球热门影片（page=${TMDB_PAGE}）`)
} catch (e: any) {
  console.error(`[tmdb] 拉取失败（${e?.message}），改用内置备选片单继续验证 UAPI 部分`)
  movies = ['奥本海默', '芭比', '沙丘2', '哥斯拉大战金刚2', '疯狂动物城', '死侍与金刚狼', '异形：夺命舰',
    '头脑特工队2', '功夫熊猫4', '速度与激情10', '碟中谍7', '巨齿鲨2', '星际穿越', '盗梦空间', '泰坦尼克号']
    .map(t => ({ title: t, year: null, popularity: 0 })).slice(0, SAMPLE_SIZE)
}
console.log('[tmdb] 片单:', movies.map(m => m.title).join('、'), '\n')

// ---- 3. 逐片 UAPI 搜索 + 提链 ----
const rows: Array<{ title: string; searchOk: boolean; error?: string; results: number; links: Array<{ url: string; platform: string; code: string | null; source: string }> }> = []
for (const [i, m] of movies.entries()) {
  const query = `${m.title} ${SUFFIX}`
  try {
    const page = await uapi.search(query, 1, SUFFIX)
    const candidates = extractPanLinks(page.results as any)
    rows.push({
      title: m.title, searchOk: true, results: page.results.length,
      links: candidates.map(c => ({ url: c.url, platform: getPanPlatform(c.url), code: c.extractCode, source: c.source }))
    })
    console.log(`[${i + 1}/${movies.length}] ${m.title}: 结果 ${page.results.length} 条，网盘链接 ${candidates.length} 条`)
  } catch (e: any) {
    rows.push({ title: m.title, searchOk: false, error: String(e?.message || e).slice(0, 120), results: 0, links: [] })
    console.log(`[${i + 1}/${movies.length}] ${m.title}: 搜索失败 ${String(e?.message || e).slice(0, 120)}`)
  }
  if (i < movies.length - 1) await new Promise(r => setTimeout(r, 1200))
}

// ---- 4. 汇总 ----
const ok = rows.filter(r => r.searchOk)
const hit = rows.filter(r => r.links.length > 0)
const allLinks = rows.flatMap(r => r.links)
const byPlatform = allLinks.reduce<Record<string, number>>((acc, l) => ({ ...acc, [l.platform]: (acc[l.platform] || 0) + 1 }), {})
const withCode = allLinks.filter(l => l.code).length
const seen = new Set<string>()
const uniqueLinks = allLinks.filter(l => !seen.has(l.url) && seen.add(l.url))

console.log('\n========== DEMO 汇总 ==========')
console.log(`片单规模: ${movies.length} 部（TMDB 全球热门 page=${TMDB_PAGE}）`)
console.log(`搜索成功: ${ok.length}/${movies.length}`)
console.log(`命中网盘链接的影片: ${hit.length}/${movies.length}（命中率 ${movies.length ? Math.round((hit.length / movies.length) * 100) : 0}%）`)
console.log(`链接总数: ${allLinks.length}（去重 ${uniqueLinks.length}）`)
console.log(`平台分布: ${JSON.stringify(byPlatform)}`)
console.log(`带提取码: ${withCode}/${allLinks.length}`)
console.log('\n样例（前 10 条）:')
for (const l of uniqueLinks.slice(0, 10)) {
  console.log(`  [${l.platform}] ${l.url}${l.code ? ` 提取码=${l.code}` : ' (无码)'} via ${l.source}`)
}

await seq.close()
process.exit(0)
