/**
 * SEO Sitemap Controller（R10）
 *
 * GET /api/sitemap.xml：动态拼接静态页 + 作品资源详情页（ONLINE 且非失效——死链不进 sitemap），
 * 内存 1h 节流缓存（不引依赖）。生产可在 CF/nginx 层把 /sitemap.xml 重写到 /api/sitemap.xml
 * （Search Console 支持任意路径 sitemap，重写非硬依赖）。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §9.5
 */
import { Context } from 'koa'
import { routeConfig } from 'koa-swagger-decorator'
import ShareRepository from '@/repository/ShareRepository'
import { info as logInfo } from '@/config/log4j'

const CACHE_TTL_MS = 3600_000
const shareRepo = new ShareRepository()

/** 站点对外域名（单一 env 源 PUBLIC_BASE_URL；缺失即整体失败——禁止占位域名进 sitemap，与 SeoCronService 同一口径） */
function resolveSiteBase(): string {
  const base = process.env.PUBLIC_BASE_URL
  if (!base) {
    throw new Error('PUBLIC_BASE_URL 未配置，sitemap 无法生成（已中止，不输出占位域名）')
  }
  return base
}

/** 静态入口页（与前端 routeMeta 目录对齐；2026-09-29 分类页随分类体系退役移除） */
const STATIC_PATHS = ['/', '/share/home', '/share/rank', '/weather', '/tools']

let cache: { at: number; xml: string } | null = null

export function invalidateSitemapCache() {
  cache = null
}

async function buildSitemap(): Promise<string> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.xml

  const siteBase = resolveSiteBase()
  const [rows, works] = await Promise.all([shareRepo.listSitemapShares(), shareRepo.listSitemapWorks()])

  // priority：静态入口 1.0 / 资源详情 0.8 / 作品页 0.7；changefreq 按内容形态
  const urls: Array<{ loc: string; updatedAt: string | null; priority: string; changefreq: string }> = [
    ...STATIC_PATHS.map(p => ({ loc: `${siteBase}${p}`, updatedAt: null as string | null, priority: '1.0', changefreq: 'daily' })),
    ...rows.map(r => ({
      loc: `${siteBase}/share/detail/${r.id}`,
      updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
      priority: '0.8',
      changefreq: 'weekly'
    })),
    ...works.map(w => ({
      loc: `${siteBase}/share/work/${w.key}`,
      updatedAt: w.updatedAt ? new Date(w.updatedAt).toISOString() : null,
      priority: '0.7',
      changefreq: 'weekly'
    }))
  ]
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(u =>
        `  <url>\n    <loc>${u.loc}</loc>\n` +
        (u.updatedAt ? `    <lastmod>${u.updatedAt}</lastmod>\n` : '') +
        `    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n') +
    `\n</urlset>`

  cache = { at: Date.now(), xml }
  logInfo(`[SeoSitemap] sitemap 已生成：静态 ${STATIC_PATHS.length} + 资源 ${rows.length} + 作品 ${works.length} 条`)
  return xml
}

class SeoSitemapController {
  @routeConfig({
    method: 'get',
    path: '/sitemap.xml',
    summary: 'sitemap.xml（公开）：静态页 + 在线且非失效资源详情页，1h 缓存',
    tags: ['资源分享']
  })
  async sitemap(ctx: Context) {
    try {
      ctx.type = 'application/xml; charset=utf-8'
      ctx.body = await buildSitemap()
    } catch {
      ctx.type = 'application/xml; charset=utf-8'
      ctx.body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>'
    }
  }
}

export default SeoSitemapController
