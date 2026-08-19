/**
 * @file 文件服务
 * @description 文件管理器的核心服务，负责文件元数据缓存、缩略图生成、文件打开/保存/解析等本地操作。
 *              2026-08 重构后，文件搜索相关接口（searchFiles / getFilesByCategory /
 *              getDirectorySuggestions / getFileCounts）当前返回空数据，等待后续接入新检索方案。
 */
import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'
import {
  fileMetadataRepo,
  fileThumbnailRepo,
  fileOpenConfigSequelizeRepo,
} from '../repository/sequelize'
import { ThumbnailService } from './thumbnailService'

/**
 * 格式化日期时间，处理空值情况
 */
function formatDateTime(dateValue: Date | string | null | undefined): string {
  if (!dateValue) return ''
  const date = typeof dateValue === 'string' ? new Date(dateValue) : dateValue
  if (isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

/** 文件搜索结果项 */
export interface FileResult {
  name: string
  path: string
  extension: string
  size: number
  dateModified: string
  dateCreated: string
  hash: string
  /** 缩略图信息（仅图片/视频文件有值） */
  thumbnail?: {
    url: string
    width: number
    height: number
  } | null
}

/** 搜索结果 */
export interface SearchResult {
  files: FileResult[]
  total?: number
  page?: number
  pageSize?: number
  totalPages: number
  currentPage: number
  success?: boolean
}

/** 文件分类计数 */
export interface FileCounts {
  all: number
  image: number
  document: number
  code: number
  video: number
  audio: number
  archive: number
  executable: number
  other: number
}

/** 分类扩展名映射 */
const CATEGORY_EXTENSIONS: Record<string, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff', 'raw'],
  document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'md', 'csv'],
  code: ['js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'css', 'scss', 'sass', 'less', 'json', 'xml', 'yaml', 'yml', 'py', 'java', 'c', 'cpp', 'h', 'go', 'rs', 'rb', 'php'],
  video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
  audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
  executable: ['exe', 'msi', 'bat', 'cmd', 'sh', 'dmg', 'deb', 'rpm', 'app'],
}

/**
 * 单例模式：确保自动索引和 API 路由共享同一个实例
 */
let fileServiceInstance: FileService | null = null

export class FileService {
  private thumbnailService: ThumbnailService

  constructor() {
    this.thumbnailService = ThumbnailService.getInstance()
  }

  static getInstance(): FileService {
    if (!fileServiceInstance) {
      fileServiceInstance = new FileService()
    }
    return fileServiceInstance
  }

  /**
   * 构造一个空 SearchResult，用于搜索接口的占位返回。
   */
  private buildEmptySearchResult(page: number, pageSize: number): SearchResult {
    return {
      files: [],
      total: 0,
      page,
      pageSize,
      totalPages: 0,
      currentPage: page,
      success: true,
    }
  }

  /**
   * 搜索文件（占位：返回空数据）
   */
  async searchFiles(
    query: string,
    page: number,
    pageSize: number,
    _options: {
      fileType?: string
      extensions?: string[]
      minSize?: number
      maxSize?: number
      directoryPaths?: string[]
      directoryKeyword?: string
    } = {}
  ): Promise<SearchResult> {
    void query
    return this.buildEmptySearchResult(page, pageSize)
  }

  /**
   * 按分类获取文件（占位：返回空数据）
   */
  async getFilesByCategory(
    category: string,
    page: number,
    pageSize: number,
    directoryPaths?: string[],
    directoryKeyword?: string
  ): Promise<SearchResult> {
    void category
    void directoryPaths
    void directoryKeyword
    return this.buildEmptySearchResult(page, pageSize)
  }

  /**
   * 获取目录建议（占位：返回空数据）
   */
  async getDirectorySuggestions(_keyword: string, limit: number): Promise<string[]> {
    return []
  }

  /**
   * 获取文件分类计数（占位：返回全 0）
   */
  async getFileCounts(): Promise<FileCounts> {
    return {
      all: 0,
      image: 0,
      document: 0,
      code: 0,
      video: 0,
      audio: 0,
      archive: 0,
      executable: 0,
      other: 0,
    }
  }

  /**
   * 计算文件 MD5 哈希
   */
  async calculateHash(filePath: string): Promise<string> {
    // 先查缓存
    const cached = await fileMetadataRepo.findByPath(filePath)
    if (cached?.hash) return cached.hash

    // 计算哈希
    const fileBuffer = await fs.readFile(filePath)
    const hash = crypto.createHash('md5').update(fileBuffer).digest('hex')

    // 保存到缓存
    const fileName = path.basename(filePath)
    const extension = path.extname(filePath).slice(1).toLowerCase()
    await fileMetadataRepo.upsert({
      filePath,
      fileName,
      extension,
      hash,
      hashCalculatedAt: new Date(),
    })

    return hash
  }

  /**
   * 获取文件缩略图
   */
  async getThumbnail(filePath: string): Promise<{
    url: string
    width: number
    height: number
  } | null> {
    // 先查缓存
    const cached = await fileThumbnailRepo.findByFilePath(filePath)
    if (cached) {
      return {
        url: `/api/files/thumbnail/${cached.id}/image`,
        width: cached.width,
        height: cached.height,
      }
    }

    // 检查是否是媒体文件
    const ext = path.extname(filePath).slice(1).toLowerCase()
    if (!this.thumbnailService.isMediaFile(ext)) {
      return null
    }

    // 按需生成缩略图
    try {
      const stat = await fs.stat(filePath)
      const result = await this.thumbnailService.generateThumbnail(
        filePath,
        0, // 不需要 fileId
        ext,
        stat.size
      )

      if (result.success) {
        const thumbnailType = this.thumbnailService.isVideoFile(ext) ? 'video' : 'image'
        const saved = await this.thumbnailService.saveThumbnailRecord(
          filePath, // 使用 filePath 而不是 fileId
          result,
          thumbnailType as any,
          stat.size
        )

        return {
          url: `/api/files/thumbnail/${saved.id}/image`,
          width: result.width,
          height: result.height,
        }
      }
    } catch (error) {
      console.error(`[FileService] 生成缩略图失败: ${filePath}`, error)
    }

    return null
  }

  // ==================== 保留的旧接口（兼容） ====================

  /**
   * 获取文件打开方式配置列表
   */
  async getFileOpenConfigs(): Promise<Array<{
    extension: string
    open_method: string
    internal_viewer: string | null
  }>> {
    const configs = await fileOpenConfigSequelizeRepo.findAll()
    return configs.map((c: any) => ({
      extension: c.extension,
      open_method: c.openWith || '',
      internal_viewer: c.internal_viewer,
    }))
  }

  /**
   * 获取单个文件类型的打开方式配置
   */
  async getFileOpenConfig(extension: string): Promise<{
    open_method: string
    internal_viewer: string | null
  } | null> {
    const config = await fileOpenConfigSequelizeRepo.findByExtension(extension)
    if (!config) return null
    return {
      open_method: config.openWith || '',
      internal_viewer: config.internal_viewer || null,
    }
  }

  /**
   * 保存文件打开方式配置
   */
  async saveFileOpenConfig(
    extension: string,
    openMethod: string,
    internalViewer: string | null
  ): Promise<void> {
    await fileOpenConfigSequelizeRepo.save({
      extension,
      openWith: openMethod,
    })
    void internalViewer
  }

  /**
   * 删除文件打开方式配置
   */
  async deleteFileOpenConfig(extension: string): Promise<void> {
    await fileOpenConfigSequelizeRepo.deleteByExtension(extension)
  }

  /**
   * 打开文件（读取内容）
   */
  async openFile(filePath: string): Promise<string> {
    try {
      await fs.access(filePath)
      const content = await fs.readFile(filePath, 'utf-8')
      return content
    } catch (error: any) {
      console.error('[FileService] 打开文件失败:', error)
      if (error.code === 'ENOENT') {
        throw new Error('文件不存在，可能已被删除或移动')
      }
      throw new Error('Failed to open file')
    }
  }

  /**
   * 保存文件
   */
  async saveFile(filePath: string, content: string): Promise<void> {
    try {
      await fs.writeFile(filePath, content, 'utf-8')
    } catch (error) {
      console.error('[FileService] 保存文件失败:', error)
      throw new Error('Failed to save file')
    }
  }

  /**
   * 获取图片文件 Buffer
   */
  async getImageBuffer(filePath: string): Promise<Buffer> {
    try {
      const buffer = await fs.readFile(filePath)
      return buffer
    } catch (error) {
      console.error('[FileService] 读取图片失败:', error)
      throw new Error('Failed to read image file')
    }
  }

  /**
   * 用系统默认程序打开文件
   */
  async openWithSystem(filePath: string): Promise<void> {
    try {
      const { exec } = await import('child_process')
      const platform = process.platform

      let command: string
      if (platform === 'win32') {
        command = `start "" "${filePath}"`
      } else if (platform === 'darwin') {
        command = `open "${filePath}"`
      } else {
        command = `xdg-open "${filePath}"`
      }

      exec(command, (error) => {
        if (error) {
          console.error('[FileService] 系统打开文件失败:', error)
        }
      })
    } catch (error) {
      console.error('[FileService] 系统打开文件失败:', error)
      throw new Error('Failed to open file with system')
    }
  }

  /**
   * 解析 docx 文件内容为 HTML
   */
  async parseDocx(filePath: string): Promise<{ html: string; text: string }> {
    try {
      const mammoth = await import('mammoth')
      const result = await mammoth.default.convertToHtml({ path: filePath })
      const textResult = await mammoth.default.extractRawText({ path: filePath })

      return {
        html: result.value,
        text: textResult.value
      }
    } catch (error) {
      console.error('[FileService] 解析 DOCX 失败:', error)
      throw new Error('Failed to parse docx file')
    }
  }
}
