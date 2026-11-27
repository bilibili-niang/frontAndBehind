/**
 * SEO Sitemap Service（R10；2026-10-26 全栈优化整改 B3 从 SeoSitemapController 下沉）
 *
 * GET /api/sitemap.xml 的数据源：动态拼接静态页 + 作品资源详情页（ONLINE 且非失效——死链不进 sitemap）。
 * 2026-11-20 优化：改为读 cron_config 物化快照（dataClean 定时任务预计算），
 * 去掉 1h 内存缓存——避免缓存过期后首次请求阻塞 2.6-3.9s。
 * 2026-11-20 双域名：站点域名收口为多站点列表（PUBLIC_BASE_URL + PUBLIC_BASE_URL_SECONDARY），
 * 按请求 Host 输出对应站点的 <loc>，快照按站点分别存两份。
 * 生产可在 CF/nginx 层把 /sitemap.xml 重写到 /api/sitemap.xml
 * （Search Console 支持任意路径 sitemap，重写非硬依赖）。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §9.5；分层整改见 .docs/10-26/全栈优化整改需求文档.md §5-B3
 */
import ShareRepository from '@/repository/ShareRepository'
import { info as logInfo, warn as logWarn } from '@/config/log4j'

const shareRepo = new ShareRepository()

/**
 * 站点域名清单（单一 env 源）。
 *
 * - `PUBLIC_BASE_URL`（必填）：主站 www，缺失即整体失败——禁止占位域名进 sitemap
 * - `PUBLIC_BASE_URL_SECONDARY`（可选）：第二站点 zandian，未配置则只有主站一份
 *
 * 与 SeoCronService.resolveSiteBases 同一口径（改此处两处同时生效）。
 */
export function resolveSiteBases(): string[] {
  const primary = process.env.PUBLIC_BASE_URL
  if (!primary) {
    throw new Error('PUBLIC_BASE_URL 未配置，sitemap 无法生成（已中止，不输出占位域名）')
  }
  const secondary = process.env.PUBLIC_BASE_URL_SECONDARY
  return secondary ? [primary, secondary] : [primary]
}

/** 请求 Host → 站点根（剥端口与大小写差异；未匹配走主站，与前端 vite-plugin-seo-host 同口径） */
export function resolveSiteBaseForHost(hostHeader: string | undefined): string {
  const bases = resolveSiteBases()
  const host = (hostHeader || '').split(':')[0].trim().toLowerCase()
  const matched = bases.find((b) => {
    try {
      return new URL(b).host.toLowerCase() === host
    } catch {
      return false
    }
  })
  return matched ?? bases[0]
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

/**
 * 多语 alternates 口径（P5 SEO D4，与前端 :localePrefix(en|ja)? 同口径）：
 * zh-CN 无前缀（保护既有中文收录），en-US → /en/*，ja-JP → /ja/*
 */
const SITE_LOCALES = [
  { hreflang: 'zh-CN', prefix: '' },
  { hreflang: 'en-US', prefix: '/en' },
  { hreflang: 'ja-JP', prefix: '/ja' }
] as const

/** 资源增删改后失效 sitemap 快照（原从 controller 深路径导出，B3 起归位 service 层） */
export function invalidateSitemapCache() {
  // 快照存 cron_config，写路径失效通过 dataClean 定时刷新覆盖
  // 此函数保留导出兼容旧调用方，实际无效
}

/** 单站点 sitemap 快照 key（按站点域名分份，避免两站互相覆盖） */
function snapshotKeyFor(siteBase: string): string {
  const host = new URL(siteBase).host
  return `sitemap_snapshot:${host}`
}

/** 一次拉取共享数据（两站内容一致，只查一遍库） */
interface SitemapRows {
  shares: Array<{ id: string; updatedAt: Date | null }>
  works: Array<{ key: string; updatedAt: Date | null }>
}

async function fetchSitemapRows(): Promise<SitemapRows> {
  const [shares, works] = await Promise.all([shareRepo.listSitemapShares(), shareRepo.listSitemapWorks()])
  return { shares, works }
}

/** XML 五字符转义——loc 含作品 slug（源自标题，可能带裸 & 空格等），未转义会导致整份 sitemap 解析失败（2026-11-25 修复） */
function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** 由共享数据拼出单站点 XML（loc 用该站点根；每个逻辑页出三语 URL + xhtml:link alternates） */
export function buildSitemapXmlFor(
  siteBase: string,
  rows: SitemapRows
): string {
  // priority：静态入口 1.0 / 资源详情 0.8 / 作品页 0.7；changefreq 按内容形态
  const paths: Array<{ path: string; updatedAt: string | null; priority: string; changefreq: string }> = [
    ...STATIC_PATHS.map(p => ({ path: p, updatedAt: null as string | null, priority: '1.0', changefreq: 'daily' })),
    ...rows.shares.map(r => ({
      path: `/share/detail/${r.id}`,
      updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
      priority: '0.8',
      changefreq: 'weekly'
    })),
    ...rows.works.map(w => ({
      path: `/share/work/${encodeURIComponent(w.key)}`,
      updatedAt: w.updatedAt ? new Date(w.updatedAt).toISOString() : null,
      priority: '0.7',
      changefreq: 'weekly'
    }))
  ]
  const localized = (localePrefix: string, path: string): string =>
    // 根路径的多语形态直接指向 /landing，避免 sitemap 收录重定向链（/en → /en/landing）；
    // zh 无前缀根路径保持 '/'，不动既有中文收录
    path === '/'
      ? localePrefix ? `${siteBase}${localePrefix}/landing` : `${siteBase}/`
      : `${siteBase}${localePrefix}${path}`
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    paths
      .flatMap(u =>
        SITE_LOCALES.map(locale =>
          `  <url>\n    <loc>${escapeXml(localized(locale.prefix, u.path))}</loc>\n` +
          SITE_LOCALES.map(alt =>
            `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${escapeXml(localized(alt.prefix, u.path))}"/>\n`
          ).join('') +
          (u.updatedAt ? `    <lastmod>${u.updatedAt}</lastmod>\n` : '') +
          `    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        )
      )
      .join('\n') +
    `\n</urlset>`
  )
}

/** 读取单站点物化快照 */
async function readSitemapSnapshot(siteBase: string): Promise<string | null> {
  try {
    const { default: CronConfigRepository } = await import('@/repository/CronConfigRepository')
    const repo = new CronConfigRepository()
    return await repo.getJson<string | null>(snapshotKeyFor(siteBase), null)
  } catch {
    return null
  }
}

/** 写入单站点物化快照 */
async function writeSitemapSnapshot(siteBase: string, xml: string): Promise<void> {
  const { default: CronConfigRepository } = await import('@/repository/CronConfigRepository')
  const repo = new CronConfigRepository()
  await repo.setJson(snapshotKeyFor(siteBase), xml, `sitemap XML 快照（${new URL(siteBase).host}，dataClean 定时刷新）`)
}

/**
 * 刷新全部站点的 sitemap 快照（供 dataClean 定时任务调用）。
 * 两站共享同一批库数据，只查一遍库再分别拼 XML。
 */
export async function refreshSitemapSnapshot(): Promise<void> {
  const bases = resolveSiteBases()
  const rows = await fetchSitemapRows()
  for (const base of bases) {
    try {
      const xml = buildSitemapXmlFor(base, rows)
      await writeSitemapSnapshot(base, xml)
      logInfo(`[SeoSitemap] sitemap 快照已刷新 ${new URL(base).host}，大小 ${(xml.length / 1024).toFixed(1)}KB`)
    } catch (e) {
      logWarn(`[SeoSitemap] sitemap 快照写入失败 ${base}: ${(e as Error).message}`)
    }
  }
}

/**
 * 获取指定站点的 sitemap XML（读 cron_config 快照；快照缺失时同步生成并写入）。
 *
 * @param hostHeader 请求 Host 头（含端口亦可），用于选择站点；未匹配走主站
 */
export async function getSitemapXml(hostHeader?: string): Promise<string> {
  const siteBase = resolveSiteBaseForHost(hostHeader)
  const snapshot = await readSitemapSnapshot(siteBase)
  if (snapshot) return snapshot
  // 快照不存在（首次部署/快照损坏）：同步生成一次并写入
  const xml = buildSitemapXmlFor(siteBase, await fetchSitemapRows())
  try {
    await writeSitemapSnapshot(siteBase, xml)
  } catch { /* 写入失败不影响本次返回 */ }
  return xml
}
