/**
 * 用真实关键词跑知乎 Provider 原型（2026-09-08）
 *
 * 运行：cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/zhihu-search-demo/run-demo.mts "流浪地球 网盘"
 *   ZHIHU_COOKIE="d_c0=xxx; z_c0=xxx" npx tsx ... （可选：配登录态 cookie 提升可见性）
 */

import { ZhihuProvider } from './zhihu-provider.ts'

const keyword = process.argv[2] || '流浪地球 网盘'
const cookie = process.env.ZHIHU_COOKIE || ''

const provider = new ZhihuProvider({ cookie: cookie || undefined, maxResults: 10 })

console.log(`关键词: ${keyword}  cookie: ${cookie ? '已配置' : '游客态（自动获取）'}\n`)

try {
  const page = await provider.search(keyword, 1)
  console.log(`searchUrl: ${page.searchUrl}  结果数: ${page.results.length}\n`)
  for (const [i, r] of page.results.entries()) {
    console.log(`${i + 1}. ${r.title}`)
    console.log(`   ${r.url}`)
    console.log(`   ${r.snippet.slice(0, 100)}`)
  }
  if (!page.results.length) {
    console.log('（空结果 —— 对照 probe-zhihu.mts 的状态码判断拦截层）')
  }
} catch (e: any) {
  console.error(`失败: ${e.name}: ${e.message}`)
  console.error('\n401/403 → 缺 x-zse-96 签名（demo 未实现），下一步：配登录 cookie 试 / 走 TikHub / 实现签名')
  process.exit(1)
}
