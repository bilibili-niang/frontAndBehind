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
  'XUNLEI',    // 迅雷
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
  XUNLEI: '迅雷',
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

export type ShareStatus = typeof SHARE_STATUS[keyof typeof SHARE_STATUS]

/** 举报原因 */
export const REPORT_REASONS = {
  PORN: 0,          // 色情
  AD: 1,            // 广告
  INFRINGE: 2,      // 侵权
  OTHER: 3          // 其他
} as const

export type ReportReason = typeof REPORT_REASONS[keyof typeof REPORT_REASONS]

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  0: '色情',
  1: '广告',
  2: '侵权',
  3: '其他'
}

/** 评论状态 */
export const COMMENT_STATUS = {
  NORMAL: 0,    // 正常
  DELETED: 1    // 已删除
} as const

/** 举报状态 */
export const REPORT_STATUS = {
  PENDING: 0,   // 待处理
  HANDLED: 1,   // 已处理
  IGNORED: 2    // 已忽略
} as const

/** 举报阈值（达此数自动下架） */
export const REPORT_THRESHOLD_AUTO_OFFLINE = 10

/** 平台识别正则（PRD v0.1 §12.2） */
export const PLATFORM_PATTERNS: Record<SharePlatform, RegExp> = {
  ALIYUN: /aliyundrive\.com|alipan\.com/i,
  QUARK: /quark\.cn|quarkpan\.cn/i,
  BAIDU: /pan\.baidu\.com/i,
  XUNLEI: /pan\.xunlei\.com/i,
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