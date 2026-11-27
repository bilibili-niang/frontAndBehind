/** P5 验证：sitemap 三语 URL + xhtml:link alternates 实际输出。 */
import { buildSitemapXmlFor } from '../../backend/apps/crossPlatformBackend/src/service/Share/SeoSitemapService'

const xml = buildSitemapXmlFor('https://www.fight4beauty.com', {
  shares: [{ id: 'abc123', updatedAt: new Date('2026-11-20T00:00:00Z') }],
  works: [{ key: 'work-1', updatedAt: null }]
})

const checks: Array<[string, boolean]> = [
  ['urlset 带 xmlns:xhtml', xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"')],
  ['zh 首页无前缀', xml.includes('<loc>https://www.fight4beauty.com/</loc>')],
  ['en 首页指向 landing', xml.includes('<loc>https://www.fight4beauty.com/en/landing</loc>')],
  ['ja 详情前缀', xml.includes('<loc>https://www.fight4beauty.com/ja/share/detail/abc123</loc>')],
  ['hreflang=zh-CN', xml.includes('hreflang="zh-CN"')],
  ['hreflang=en-US', xml.includes('hreflang="en-US"')],
  ['hreflang=ja-JP', xml.includes('hreflang="ja-JP"')],
  ['lastmod 保留', xml.includes('<lastmod>2026-11-20T00:00:00.000Z</lastmod>')]
]
for (const [name, ok] of checks) console.log(ok ? 'PASS' : 'FAIL', name)
if (checks.some(([, ok]) => !ok)) process.exit(1)
console.log('\n--- 首页 url 片段 ---')
console.log(xml.slice(xml.indexOf('<url>'), xml.indexOf('</url>') + 6))
