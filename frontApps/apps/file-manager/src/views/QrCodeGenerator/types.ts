/**
 * 二维码生成历史记录项
 */
export interface QrCodeHistoryItem {
  /** 记录ID */
  id: number
  /** 基础链接 */
  base_url: string
  /** 生成的完整URL */
  generated_url: string
  /** 是否拼接时间参数 */
  append_time: boolean
  /** 二维码大小 */
  qr_size: number
  /** 纠错级别 */
  error_correction_level: string
  /** 创建时间 */
  created_at: string
}

/**
 * 二维码配置
 */
export interface QrCodeConfig {
  /** 基础链接 */
  base_url: string
  /** 是否拼接时间参数 */
  append_time: boolean
  /** 二维码大小 */
  qr_size: number
  /** 纠错级别 */
  error_correction_level: string
}
