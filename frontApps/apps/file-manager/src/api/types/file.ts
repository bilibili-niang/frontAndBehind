/**
 * 文件相关类型
 */

/**
 * 文件打开方式配置
 */
export interface FileOpenConfig {
  extension: string
  open_method: 'system' | 'internal'
  internal_viewer: 'editor' | 'image' | 'pdf' | 'docx' | 'media' | null
}

/**
 * 驱动器信息
 */
export interface AvailableDrivesResponse {
  success: boolean
  drives: string[]
}

/**
 * 文件打开配置列表响应
 */
export interface FileOpenConfigsResponse {
  success: boolean
  configs: FileOpenConfig[]
}
