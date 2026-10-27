/**
 * Share 业务域 - 枚举常量定义
 *
 * 来源：PRD v0.1 §3.3.1 platform 字段类型选择
 * Story: 1.1-db-migration (AC #1, platform 字段用 VARCHAR + 应用层校验)
 *
 * 平台识别正则：见 PRD v0.1 §12.2
 */

export const SHARE_PLATFORMS = [
  'ALIYUN',    // 阿里云盘
  'QUARK',     // 夸克网盘
  'BAIDU',     // 百度网盘
  'PAN_115',   // 115 网盘
  'LANZOU',    // 蓝奏云
  'PAN_123',   // 123 网盘
  'TIANYI',    // 天翼云盘（电信 cloud.189.cn / 21cn）
  'CMCC',      // 移动云盘（中国移动 caiyun/yun.139.com，原和彩云）
  'MAGNET',    // 磁力/电驴（magnet:? / ed2k://，无文件树，靠发布名识别）
  'ONEDRIVE',  // OneDrive
  'GOOGLE',    // Google Drive
  'OTHER'      // 兜底
] as const

/**
 * 有文件树获取能力的平台白名单——与 platformProbers 的 API 级探测器
 * （quarkProber/aliyunProber/baiduProber）对齐。其余平台（115/天翼/123盘/蓝奏云等）
 * 分享列表 API 需登录态，仅能走 htmlFallback 文案判活（tree 恒 null），结构上建不了树，
 * noTree 批刷等按树工作的队列须排除（2026-09-29：否则 1.27 万条永无树资源在队列里
 * 反复白探）。新平台实现 API 级探测器后在此追加。
 */
export const TREE_CAPABLE_PLATFORMS = ['ALIYUN', 'BAIDU', 'QUARK'] as const

export type SharePlatform = typeof SHARE_PLATFORMS[number]

export const SHARE_PLATFORM_LABELS: Record<SharePlatform, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克网盘',
  BAIDU: '百度网盘',
  PAN_115: '115 网盘',
  LANZOU: '蓝奏云',
  PAN_123: '123 网盘',
  TIANYI: '天翼云盘',
  CMCC: '移动云盘',
  MAGNET: '磁力/电驴',
  ONEDRIVE: 'OneDrive',
  GOOGLE: 'Google Drive',
  OTHER: '其他'
}

/** 分享状态 */
export const SHARE_STATUS = {
  ONLINE: 0,    // 上架
  OFFLINE: 1,   // 已下架
  DELETED: 2    // 已删除
} as const

export const SHARE_SOURCE_TYPE = {
  MANUAL: 'manual',
  CRAWL: 'crawl',
  IMPORT: 'import' // 批量外部导入（如 excel 备份收录），语义等同 crawl 的「内容资源」，区别于 manual 测试行
} as const

/** C 端/管理端「内容资源」口径（公开列表、健康统计、管理列表默认值共用） */
export const PUBLIC_SOURCE_TYPES: readonly ShareSourceType[] = [SHARE_SOURCE_TYPE.CRAWL, SHARE_SOURCE_TYPE.IMPORT]

export type ShareSourceType = typeof SHARE_SOURCE_TYPE[keyof typeof SHARE_SOURCE_TYPE]

export type ShareStatus = typeof SHARE_STATUS[keyof typeof SHARE_STATUS]

/**
 * notFound 落库后多少天内不重查（避免空结果反复打 TMDB API）。
 * 唯一来源：TmdbMetaService 重查策略与 ShareRepository 健康度 notFoundStale 口径共用
 */
export const NOT_FOUND_RETRY_MS = 7 * 24 * 3600 * 1000

/**
 * 链接健康状态（share.linkStatus）
 * 与运营状态 status 正交：status 是运营决策（人工上下架/举报下架），
 * linkStatus 是对网盘分享链接的客观探测结果，由链接检测接口手动触发写入。
 */
export const LINK_STATUS = {
  UNCHECKED: 0, // 未检测
  VALID: 1,     // 有效（能拿到分享标题/stoken/提取码页）
  INVALID: 2,   // 失效（命中失效文案 / HTTP 404）
  ERROR: 3      // 检测异常（网络不通/触发风控，不代表资源失效）
} as const

export type LinkStatus = typeof LINK_STATUS[keyof typeof LINK_STATUS]

/** 投诉类型（share_report.reportType） */
export const REPORT_TYPE = {
  INFRINGEMENT: 'infringement' // 侵权
} as const

export type ReportType = (typeof REPORT_TYPE)[keyof typeof REPORT_TYPE]

export const REPORT_TYPE_LABELS: Record<string, string> = {
  infringement: '侵权'
}

/** 投诉处理状态（share_report.status）——与 schema/share/ShareReport.ts 的 REPORT_STATUS 同步维护 */
export const REPORT_STATUS = {
  PENDING: 0,   // 待处理
  HANDLED: 1,   // 已处理
  IGNORED: 2    // 已忽略
} as const

export type ReportStatus = (typeof REPORT_STATUS)[keyof typeof REPORT_STATUS]

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  0: '待处理',
  1: '已处理',
  2: '已忽略'
}

/** share.source 落库值域（单一来源；搜索提取候选域见 PanCrawl/search/types.ts——telegram 来自频道监听线） */
export const SHARE_SOURCES = ['telegram', 'page_html', 'search_text', 'search_url'] as const

export type ShareSource = typeof SHARE_SOURCES[number]

/**
 * share.source 链接来源标签（邮件日报等人类可读场景，避免直接透出 page_html 这类内部提链线代号）。
 * 值域 = SHARE_SOURCES；NULL 落库由 MailReportService 归一为 unknown。
 * 语义对照：telegram=频道时间线游标增量拉取（telegramChannel.job）；
 * page_html=panCrawl 关键词搜索后从消息/页面正文提链；search_text=同搜索线但链接出现在标题行。
 * ⚠️ page_html 本义是「搜索 provider 正文提链线」，当前生产 cron_config 仅启用 tgChannel provider
 * （2026-10-12 起），标签故锚定「TG频道搜索」；日后启用网页搜索引擎需同步调整本表。
 */
export const SHARE_SOURCE_LABELS: Record<ShareSource | 'unknown', string> = {
  telegram: 'TG频道监听',
  page_html: 'TG频道搜索',
  search_text: 'TG搜索标题行',
  search_url: '搜索直链',
  unknown: '其他'
}

/** 来源标签兜底取值：未登记的原始值原样透出（防枚举漂移时静默丢信息） */
export function shareSourceLabel(source?: string | null): string {
  if (!source) return '其他'
  return (SHARE_SOURCE_LABELS as Record<string, string>)[source] ?? source
}

/** 平台识别正则（PRD v0.1 §12.2） */
/**
 * 平台名搜索后缀（标题线反搜/补源的搜索词用）。
 * 单一来源：ShareResupplyService / TmdbFollowService 共用；
 * 未知平台无后缀（Partial 语义），调用方自行判空
 */
export const PLATFORM_SEARCH_SUFFIX: Partial<Record<SharePlatform, string>> = {
  BAIDU: '百度网盘',
  QUARK: '夸克网盘',
  ALIYUN: '阿里云盘'
}

export const PLATFORM_PATTERNS: Record<SharePlatform, RegExp> = {
  ALIYUN: /aliyundrive\.com|alipan\.com/i,
  QUARK: /quark\.cn|quarkpan\.cn/i,
  BAIDU: /pan\.baidu\.com/i,
  PAN_115: /\b115\.com|115cdn\.com/i,
  LANZOU: /lanzou[a-z]*\.com/i,
  // 123pan 主域 + 常见变号域（123912/123865，excel 导入实测）
  PAN_123: /123pan\.com|123912\.com|123865\.com/i,
  TIANYI: /cloud\.189\.cn|content\.21cn\.com/i,
  CMCC: /(caiyun|yun)\.139\.com/i,
  // 磁力/电驴链接无域名，锚定协议头（detectPlatform 按序 test，需在 OTHER 兜底前命中）
  MAGNET: /^magnet:\?|^ed2k:\/\//i,
  ONEDRIVE: /1drv\.ms|onedrive\.live\.com|sharepoint\.com/i,
  GOOGLE: /drive\.google\.com/i,
  OTHER: /.*/
}

/** 根据 URL 自动识别网盘平台 */
export function detectPlatform(url: string): SharePlatform {
  for (const [platform, pattern] of Object.entries(PLATFORM_PATTERNS) as Array<[SharePlatform, RegExp]>) {
    if (platform === 'OTHER') continue
    if (pattern.test(url)) return platform
  }
  return 'OTHER'
}
/**
 * R5 分类筛选：TMDB 类型白名单（zh-CN genres 名称，与 tmdbDetailToMeta 落库值同源）。
 * 筛选参数必须命中白名单才生效——防 LIKE 注入，同时保证与前端下拉一致。
 */
export const TMDB_GENRE_WHITELIST = [
  '剧情', '喜剧', '动作', '爱情', '科幻', '动画', '悬疑', '惊悚', '恐怖',
  '犯罪', '奇幻', '冒险', '战争', '歌舞', '历史', '西部', '传记', '运动', '灾难', '黑色电影',
  '纪录', '短片', '音乐', '家庭', '儿童', '现实', '武侠', '古装'
] as const

export type TmdbGenre = (typeof TMDB_GENRE_WHITELIST)[number]

/**
 * 影视/条目元数据来源清单（2026-10-09 常量真源收口）
 *
 * 此前同一来源清单散落多处手工维护（Share.ts TmdbMetaSource、ShareItem.ts ItemExternalSource、
 * MetaProvider/index.ts isMetaSource、ItemService toExternalSource、admin-helpers 白名单），
 * youku 上线时 admin-helpers 白名单即漏同步。收口为单一数组 + 类型派生：
 * 新增来源 = 本数组加一项 → providers 注册表由 TS Record 完整性检查强制补齐。
 *
 * ⚠️ 前端镜像：frontApps/packages/config/src/share.ts 的 META_SOURCES——前后端一致性由
 * backend/.test/crossPlatformBackend/unit/constants-enum-parity.test.ts 机器校验
 */
export const META_SOURCES = ['tmdb', 'anilist', 'bangumi', 'game', 'googlebooks', 'douban', 'youku'] as const

/** 可搜索来源（每个值必须对应 MetaProvider/index.ts providers 注册表里的一个 Provider） */
export type SearchableMetaSource = (typeof META_SOURCES)[number]

/** 元数据来源全集（+custom=管理员自定义填写，不参与搜索；历史数据缺省视为 tmdb） */
export type TmdbMetaSource = SearchableMetaSource | 'custom'
