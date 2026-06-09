/**
 * 文件搜索页面常量定义
 */

export {
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  AUDIO_EXTENSIONS,
  DOCUMENT_EXTENSIONS,
  CODE_EXTENSIONS,
  ARCHIVE_EXTENSIONS,
  EXECUTABLE_EXTENSIONS
} from '@pkg/config'

export {
  isImageFile,
  isVideoFile,
  isAudioFile,
  isDocumentFile
} from '@pkg/utils'

export {
  formatFileSize,
  formatDuration
} from '@pkg/utils'

// ==================== 文件类型分类映射 ====================

/** 文件类型分类选项 */
export const FILE_CATEGORY_OPTIONS = [
  { label: '全部文件', value: 'all' },
  { label: '图片', value: 'image' },
  { label: '视频', value: 'video' },
  { label: '音频', value: 'audio' },
  { label: '文档', value: 'document' },
  { label: '代码', value: 'code' },
  { label: '压缩包', value: 'archive' },
  { label: '可执行', value: 'executable' }
] as const

/** 常用文件后缀选项（用于筛选器下拉） */
export const FILE_EXTENSION_OPTIONS = [
  // 图片
  { label: 'jpg', value: 'jpg' },
  { label: 'jpeg', value: 'jpeg' },
  { label: 'png', value: 'png' },
  { label: 'gif', value: 'gif' },
  { label: 'webp', value: 'webp' },
  { label: 'svg', value: 'svg' },
  // 文档
  { label: 'pdf', value: 'pdf' },
  { label: 'doc', value: 'doc' },
  { label: 'docx', value: 'docx' },
  { label: 'txt', value: 'txt' },
  { label: 'md', value: 'md' },
  { label: 'xls', value: 'xls' },
  { label: 'xlsx', value: 'xlsx' },
  { label: 'ppt', value: 'ppt' },
  { label: 'pptx', value: 'pptx' },
  // 视频
  { label: 'mp4', value: 'mp4' },
  { label: 'mkv', value: 'mkv' },
  { label: 'avi', value: 'avi' },
  { label: 'mov', value: 'mov' },
  { label: 'webm', value: 'webm' },
  // 音频
  { label: 'mp3', value: 'mp3' },
  { label: 'wav', value: 'wav' },
  { label: 'flac', value: 'flac' },
  { label: 'aac', value: 'aac' },
  // 压缩包
  { label: 'zip', value: 'zip' },
  { label: 'rar', value: 'rar' },
  { label: '7z', value: '7z' },
  { label: 'tar', value: 'tar' },
  { label: 'gz', value: 'gz' }
] as const

// ==================== 网格布局常量 ====================

/** 网格列数选项 */
export const GRID_COLUMN_OPTIONS = [3, 4, 6, 8, 10, 12] as const

/** 默认网格列数 */
export const DEFAULT_GRID_COLUMNS = 8

// ==================== 表格配置常量 ====================

/** 表格列宽度配置 */
export const TABLE_COLUMN_WIDTHS = {
  name: 230,
  path: 420,
  size: 100,
  modifiedTime: 180,
  actions: 240
} as const

/** 表格滚动宽度 */
export const TABLE_SCROLL_X = 1100

// ==================== 弹窗配置常量 ====================

/** 扩展设置弹窗宽度 */
export const EXTRA_SETTINGS_MODAL_WIDTH = 620

/** 配置垃圾桶目录弹窗宽度 */
export const RECYCLE_BIN_CONFIG_MODAL_WIDTH = 680

/** 选择目标目录弹窗宽度 */
export const MOVE_TARGET_MODAL_WIDTH = 680

/** 删除确认弹窗宽度 */
export const DELETE_CONFIRM_MODAL_WIDTH = 560

/** 最近移动目录最大保存数量 */
export const MAX_RECENT_MOVE_DIRECTORIES = 12

/**
 * 格式化日期时间
 * @param dateStr - 日期字符串或Date对象
 * @returns 格式化后的日期时间字符串，格式为 YYYY-MM-DD HH:mm
 */
export function formatDate(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '-'

  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr

  // 检查日期是否有效
  if (isNaN(date.getTime())) return '-'

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')

  return `${year}-${month}-${day} ${hours}:${minutes}`
}
