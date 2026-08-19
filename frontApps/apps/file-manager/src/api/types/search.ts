import type { PaginatedResult } from './common'

/**
 * 文件搜索结果项
 */
export interface FileResult {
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

/**
 * 搜索结果
 */
export type SearchResult = PaginatedResult<FileResult>

/**
 * 搜索选项
 */
export interface SearchOptions {
  fileType?: string
  extensions?: string[]
  minSize?: number
  maxSize?: number
  directoryPaths?: string[]
  excludeDirectoryPaths?: string[]
}

/**
 * 文件分类统计
 */
export interface FileCountByCategory {
  all: number
  image: number
  document: number
  code: number
  video: number
  audio: number
  archive: number
  executable: number
  other?: number
}
