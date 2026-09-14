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
  'ONEDRIVE',  // OneDrive
  'GOOGLE',    // Google Drive
  'OTHER'      // 兜底
] as const

export type SharePlatform = typeof SHARE_PLATFORMS[number]

export const SHARE_PLATFORM_LABELS: Record<SharePlatform, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克网盘',
  BAIDU: '百度网盘',
  PAN_115: '115 网盘',
  LANZOU: '蓝奏云',
  PAN_123: '123 网盘',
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
  CRAWL: 'crawl'
} as const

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

/** 平台识别正则（PRD v0.1 §12.2） */
/**
 * 平台名搜索后缀（标题线反搜/补源的搜索词用）。
 * 单一来源：ShareResupplyService / TmdbFollowService / LinkCheck(passcodeRecovery) 共用；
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
  PAN_123: /123pan\.com/i,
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
