/**
 * Share 域常量单一来源（审查报告 前端 B2/B6 收敛）
 *
 * 消费方：@pkg/ui resource-card（卡片短标签+链接状态）、
 * apps/admin constants/share.ts（全量平台名）、views/share-public（链接状态）
 */

/** 平台全量名称映射（后台管理/筛选用） */
export const PLATFORM_LABELS: Record<string, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克网盘',
  BAIDU: '百度网盘',
  PAN_115: '115网盘',
  LANZOU: '蓝奏云',
  PAN_123: '123盘',
  TIANYI: '天翼云盘',
  CMCC: '移动云盘',
  MAGNET: '磁力/电驴',
  ONEDRIVE: 'OneDrive',
  GOOGLE: 'GDrive',
  OTHER: '其他'
}

/** 平台短名称映射（C 端资源卡空间受限,夸克/115/123 盘用短写） */
export const PLATFORM_LABELS_CARD: Record<string, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克',
  BAIDU: '百度网盘',
  PAN_115: '115',
  LANZOU: '蓝奏云',
  PAN_123: '123 盘',
  TIANYI: '天翼',
  CMCC: '移动云',
  MAGNET: '磁力',
  ONEDRIVE: 'OneDrive',
  GOOGLE: 'GDrive',
  OTHER: '其他'
}

/** 链接健康状态（与后端 LINK_STATUS 枚举一致） */
export const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3
} as const
