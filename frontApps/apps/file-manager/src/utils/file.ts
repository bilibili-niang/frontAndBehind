import { EXTENSION_TO_CATEGORY } from '@/constants'

/**
 * 获取文件扩展名
 */
export function getFileExtension(filename: string): string {
  const ext = filename.split('.').pop()
  return ext ? ext.toLowerCase() : ''
}

/**
 * 获取文件分类
 */
export function getFileCategory(filename: string): string {
  const ext = getFileExtension(filename)
  return EXTENSION_TO_CATEGORY[ext] || 'other'
}

/**
 * 检查文件是否属于某分类
 */
export function isFileCategory(filename: string, category: string): boolean {
  return getFileCategory(filename) === category
}

/**
 * 获取分类的显示名称
 */
export function getCategoryDisplayName(category: string): string {
  const names: Record<string, string> = {
    images: '图片',
    documents: '文档',
    code: '代码',
    videos: '视频',
    audio: '音频',
    archives: '压缩包',
    executables: '可执行文件',
    other: '其他'
  }
  return names[category] || '其他'
}

/**
 * 格式化文件大小
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'

  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

/**
 * 根据文件扩展名获取图标
 */
export function getFileIcon(extension: string): string {
  const ext = extension.toLowerCase()
  const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg']
  const docExts = ['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'xls', 'xlsx', 'ppt', 'pptx']
  const videoExts = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm']
  const audioExts = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a']
  const archiveExts = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2']
  const codeExts = ['js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'css', 'scss', 'json', 'xml', 'py', 'java', 'cpp', 'c', 'h', 'go', 'rs', 'php', 'rb']

  if (imageExts.includes(ext)) return 'picture'
  if (docExts.includes(ext)) return 'file-text'
  if (videoExts.includes(ext)) return 'video'
  if (audioExts.includes(ext)) return 'audio'
  if (archiveExts.includes(ext)) return 'zip'
  if (codeExts.includes(ext)) return 'code'

  return 'file'
}
