export interface FileItem {
  id: number
  name: string
  path: string
  extension: string
  size: number
  modified_time: string
  created_time?: string
  /** 缩略图信息（仅图片/视频文件有值） */
  thumbnail?: {
    url: string
    width: number
    height: number
  } | null
}
