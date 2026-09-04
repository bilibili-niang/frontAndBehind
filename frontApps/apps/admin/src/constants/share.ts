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

/** C 端：链接状态文案 */
export const LINK_STATUS_LABEL: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: '待检测',
  [LINK_STATUS.VALID]: '有效',
  [LINK_STATUS.INVALID]: '已失效',
  [LINK_STATUS.ERROR]: '异常',
}

/** 管理端：资源状态标签（带颜色） */
export const SHARE_STATUS_TAG_LABEL: Record<number, { label: string; color: string }> = {
  [SHARE_STATUS.ONLINE]: { label: '上架', color: 'green' },
  [SHARE_STATUS.OFFLINE]: { label: '已下架', color: 'orange' },
  [SHARE_STATUS.DELETED]: { label: '已删除', color: 'red' },
}

/** 管理端：链接状态标签（带颜色） */
export const LINK_STATUS_TAG_LABEL: Record<number, { label: string; color: string }> = {
  [LINK_STATUS.UNCHECKED]: { label: '待检测', color: 'default' },
  [LINK_STATUS.VALID]: { label: '有效', color: 'green' },
  [LINK_STATUS.INVALID]: { label: '已失效', color: 'red' },
  [LINK_STATUS.ERROR]: { label: '异常', color: 'orange' },
}

/** 管理端：来源类型标签（带颜色） */
export const SOURCE_TYPE_TAG_LABEL: Record<string, { label: string; color: string }> = {
  manual: { label: '手动', color: 'blue' },
  crawl: { label: '爬取', color: 'purple' },
}
