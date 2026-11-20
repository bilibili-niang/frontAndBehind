/**
 * SEO Sitemap Service（R10；2026-10-26 全栈优化整改 B3 从 SeoSitemapController 下沉）
 *
 * GET /api/sitemap.xml 的数据源：动态拼接静态页 + 作品资源详情页（ONLINE 且非失效——死链不进 sitemap）。
 * 2026-11-20 优化：改为读 cron_config 物化快照（dataClean 定时任务预计算），
 * 去掉 1h 内存缓存——避免缓存过期后首次请求阻塞 2.6-3.9s。
 * 生产可在 CF/nginx 层把 /sitemap.xml 重写到 /api/sitemap.xml
 * （Search Console 支持任意路径 sitemap，重写非硬依赖）。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §9.5；分层整改见 .docs/10-26/全栈优化整改需求文档.md §5-B3
 */
import ShareRepository from '@/repository/ShareRepository'
import { info as logInfo, warn as logWarn } from '@/config/log4j'

const shareRepo = new ShareRepository()

/** 站点对外域名（单一 env 源 PUBLIC_BASE_URL；缺失即整体失败——禁止占位域名进 sitemap，与 SeoCronService 同一口径） */
function resolveSiteBase(): string {
  const base = process.env.PUBLIC_BASE_URL
  if (!base) {
    throw new Error('PUBLIC_BASE_URL 未配置，sitemap 无法生成（已中止，不输出占位域名）')
  }
  return base
}

/**
 * 静态入口页（与前端 routeMeta 目录对齐；2026-09-29 分类页随分类体系退役移除）。
 * 2026-11-13 口径统一：补入 /landing、/home/welcome（两页均无 noindex，为真实可收录页），
 * 并 export 供 SeoCronService.collectUrls 同源引用——改此常量 sitemap 与推送同时生效。
 */
export const STATIC_PATHS = [
  '/',
  '/landing',
  '/home/welcome',
  '/share/home',
  '/share/rank',
  '/weather',
  '/tools'
]

/** 资源增删改后失效 sitemap 快照（原从 controller 深路径导出，B3 起归位 service 层） */
export function invalidateSitemapCache() {
  // 快照存 cron_config，写路径失效通过 dataClean 定时刷新覆盖
  // 此函数保留导出兼容旧调用方，实际无效
}

async function buildSitemapXml(): Promise<string> {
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
  return (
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
  )
}

/** 读取物化快照（cron_config key = 'sitemap_snapshot'） */
async function readSitemapSnapshot(): Promise<string | null> {
  try {
    const { default: CronConfigRepository } = await import('@/repository/CronConfigRepository')
    const repo = new CronConfigRepository()
    return await repo.getJson<string | null>('sitemap_snapshot', null)
  } catch {
    return null
  }
}

/** 写入物化快照（供定时任务调用） */
export async function refreshSitemapSnapshot(): Promise<void> {
  const xml = await buildSitemapXml()
  try {
    const { default: CronConfigRepository } = await import('@/repository/CronConfigRepository')
    const repo = new CronConfigRepository()
    await repo.setJson('sitemap_snapshot', xml, 'sitemap XML 快照（dataClean 定时刷新）')
    logInfo(`[SeoSitemap] sitemap 快照已刷新，大小 ${(xml.length / 1024).toFixed(1)}KB`)
  } catch (e) {
    logWarn(`[SeoSitemap] sitemap 快照写入失败: ${(e as Error).message}`)
  }
}

/**
 * 获取 sitemap XML（读 cron_config 快照；PUBLIC_BASE_URL 缺失等失败由调用方兜底空 urlset）
 */
export async function getSitemapXml(): Promise<string> {
  const snapshot = await readSitemapSnapshot()
  if (snapshot) return snapshot
  // 快照不存在（首次部署/快照损坏）：同步生成一次并写入
  const xml = await buildSitemapXml()
  try {
    const { default: CronConfigRepository } = await import('@/repository/CronConfigRepository')
    const repo = new CronConfigRepository()
    await repo.setJson('sitemap_snapshot', xml, 'sitemap XML 快照（dataClean 定时刷新）')
  } catch { /* 写入失败不影响本次返回 */ }
  return xml
}
