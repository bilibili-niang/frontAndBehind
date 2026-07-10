import { Context } from 'koa'
import { routeConfig } from 'koa-swagger-decorator'
import { resumeRepository } from '@/repository/ResumeRepository'

/**
 * SEO 协议端点 Controller（公开访问，不需要鉴权）
 *
 * 仅负责：HTTP GET /robots.txt 和 /sitemap.xml
 * 数据源：
 *   - robots.txt：纯文本，无 DB 查询
 *   - sitemap.xml：调用 resumeRepository.findPublicList()
 *
 * 安全策略：
 *   1. sitemap.xml 受 env RESUME_PUBLIC_V2_ENABLED 控制（默认 false → 返 404）
 *   2. robots.txt 独立工作，环境感知（dev/test Disallow，prod Allow）
 *
 * 路由一览：
 *   - GET /robots.txt
 *   - GET /sitemap.xml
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

  /**
   * sitemap.xml
   * 安全开关：env RESUME_PUBLIC_V2_ENABLED 必须为 'true'，否则返 404
   *
   * URL 来源：
   *   1. 静态页面（landing, home 等）—— priority 0.8
   *   2. 公开简历（Resume 表查询）—— priority 0.6
   */
  @routeConfig({
    method: 'get',
    path: '/sitemap.xml',
    summary: 'sitemap.xml 站点地图',
    tags: ['SEO', '协议'],
    description: '站点地图。需 env RESUME_PUBLIC_V2_ENABLED=true（参考 Resume/PUBLIC_API_README.md）'
  })
  async sitemap(ctx: Context) {
    // 安全开关：默认关闭，避免误启用泄露测试数据
    if (process.env.RESUME_PUBLIC_V2_ENABLED !== 'true') {
      ctx.status = 404
      ctx.body = 'sitemap not enabled (set RESUME_PUBLIC_V2_ENABLED=true)'
      return
    }

    const publicBaseUrl = process.env.PUBLIC_BASE_URL
      || 'https://fight4beauty.com'

    // 静态公开页面（来自前端路由 + 后端 SSG 约定）
    const STATIC_ROUTES = [
      { loc: '/', priority: 1.0, changefreq: 'daily' },
      { loc: '/landing', priority: 0.8, changefreq: 'weekly' },
      { loc: '/home/welcome', priority: 0.8, changefreq: 'weekly' }
    ]

    // 查询公开简历（最多 5000 条，防止 sitemap 超过 50MB 上限）
    const resumes = await resumeRepository.findPublicList(5000)
    const today = new Date().toISOString().split('T')[0]
    const dynamicRoutes = resumes.map(r => ({
      loc: `/r/${r.id}`,
      lastmod: r.updatedAt ? new Date(r.updatedAt).toISOString().split('T')[0] : today,
      priority: 0.6,
      changefreq: 'monthly'
    }))

    const allRoutes = [
      ...STATIC_ROUTES.map(r => ({ ...r, lastmod: today })),
      ...dynamicRoutes
    ]

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allRoutes.map(r => `  <url>
    <loc>${publicBaseUrl}${r.loc}</loc>
    <lastmod>${r.lastmod}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`).join('\n')}
</urlset>
`

    ctx.type = 'application/xml; charset=utf-8'
    ctx.set('Cache-Control', 'public, max-age=1800')
    ctx.body = xml
  }
}

export { SeoProtocolController }