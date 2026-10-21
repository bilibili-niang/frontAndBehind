import { Context } from 'koa'
import { routeConfig } from 'koa-swagger-decorator'

/**
 * SEO 协议端点 Controller（公开访问，不需要鉴权）
 *
 * 仅负责：HTTP GET /robots.txt
 * （sitemap.xml 已移交 Share/SeoSitemapController——完整实现含静态页+资源详情页+1h 缓存；
 *   旧 resume 版实现受 RESUME_PUBLIC_V2_ENABLED 门控在生产恒 404，且 robots 声明的地址解析到它导致 sitemap 全链路 404，已删除）
 *
 * 安全策略：robots.txt 环境感知（dev/test Disallow，prod Allow）
 *
 * 路由一览：
 *   - GET /robots.txt
 *
 * 文档：.docs/06-24/seo后端化迁移需求.md
 */
class SeoProtocolController {
  /**
   * robots.txt
   * 环境感知策略：
   *   - production: Allow / + Sitemap 声明
   *   - 其他环境：Disallow /（避免测试数据被搜索引擎索引）
   */
  @routeConfig({
    method: 'get',
    path: '/robots.txt',
    summary: 'robots.txt 协议',
    tags: ['SEO', '协议'],
    description: '搜索引擎爬虫协议。环境感知：production 允许，其他 Disallow'
  })
  async robots(ctx: Context) {
    const isProd = process.env.NODE_ENV === 'production'
    const publicBaseUrl = process.env.PUBLIC_BASE_URL
      || 'https://fight4beauty.com'

    const content = isProd
      ? `# SuperUtils - Production
# Generated: ${new Date().toISOString()}
# Document: .docs/06-24/seo后端化迁移需求.md

User-agent: *
Allow: /

Sitemap: ${publicBaseUrl}/sitemap.xml
`
      : `# SuperUtils - ${process.env.NODE_ENV || 'development'}
# Generated: ${new Date().toISOString()}

User-agent: *
Disallow: /
`

    ctx.type = 'text/plain; charset=utf-8'
    ctx.set('Cache-Control', 'public, max-age=3600')
    ctx.body = content
  }
}

export { SeoProtocolController }
