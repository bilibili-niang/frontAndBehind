/**
 * 文件项类型
 *
 * 注意：使用 Everything 实时索引，不再有数据库自增 ID。
 * 使用 path 作为唯一标识。
 */
export interface FileItem {
  /** 文件名 */
  name: string
  /** 完整路径（如 D:\Videos\test.mp4） */
  path: string
  /** 扩展名（不含点号） */
  extension: string
  /** 文件大小（字节） */
  size: number
  /** 修改时间（ISO 格式） */
  dateModified: string
  /** 创建时间（ISO 格式） */
  dateCreated: string
  /** MD5 哈希值（按需计算，可能为空） */
  hash?: string
  /** 缩略图信息（仅图片/视频文件有值） */
  thumbnail?: {
    url: string
    width: number
    height: number
  } | null
}
