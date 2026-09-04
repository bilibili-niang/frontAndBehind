export const SHARE_STATUS = {
  ONLINE: 0,
  OFFLINE: 1,
  DELETED: 2
} as const

export const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3
} as const

export const SHARE_SOURCE_TYPE = {
  MANUAL: 'manual',
  CRAWL: 'crawl'
} as const

/** 平台名称映射 */
export const PLATFORM_LABELS: Record<string, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克网盘',
  BAIDU: '百度网盘',
  XUNLEI: '迅雷网盘',
  PAN_115: '115网盘',
  LANZOU: '蓝奏云',
  PAN_123: '123盘',
  ONEDRIVE: 'OneDrive',
  GOOGLE: 'GDrive',
  OTHER: '其他',
}

/** 平台筛选选项（Select 组件用） */
export const PLATFORM_OPTIONS = [
  { value: '', label: '全部平台' },
  ...Object.entries(PLATFORM_LABELS).map(([value, label]) => ({ value, label })),
]

/** 链接状态文案 */
export const LINK_STATUS_LABEL: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: '待检测',
  [LINK_STATUS.VALID]: '有效',
  [LINK_STATUS.INVALID]: '已失效',
  [LINK_STATUS.ERROR]: '异常',
}
