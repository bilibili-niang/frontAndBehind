import fs from 'fs/promises'
import path from 'path'
import { fork, type ChildProcess } from 'child_process'
import {
  fileSequelizeRepo,
  fileContentSequelizeRepo,
  fileOpenConfigSequelizeRepo,
  fileThumbnailRepo
} from '../repository/sequelize'
import { FileIndexer } from './fileIndexer'
import { ContentIndexer } from './contentIndexer'
import { publishIndexingProgress } from '../utils/indexingProgressBus'

/**
 * 格式化日期时间，处理空值情况
 * @param dateValue - 日期值（Date对象、字符串或null/undefined）
 * @returns 格式化后的日期字符串，格式为 YYYY-MM-DD HH:mm:ss
 */
function formatDateTime(dateValue: Date | string | null | undefined): string {
  if (!dateValue) return ''

  const date = typeof dateValue === 'string' ? new Date(dateValue) : dateValue

  // 检查日期是否有效
  if (isNaN(date.getTime())) return ''

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

export interface FileResult {
  id: number;
  name: string;
  path: string;
  extension: string;
  size: number;
  created_time: string;
  modified_time: string;
  accessed_time: string;
  hash: string;
  is_hidden: boolean;
  is_readonly: boolean;
  is_system: boolean;
  attributes: string;
  /** 缩略图信息（仅图片/视频文件有值） */
  thumbnail?: {
    url: string;
    width: number;
    height: number;
  } | null;
}

export interface SearchResult {
  files: FileResult[];
  total?: number;
  page?: number;
  pageSize?: number;
  totalPages: number;
  currentPage: number;
  success?: boolean;
}

export interface FileCounts {
  all: number;
  image: number;
  document: number;
  code: number;
  video: number;
  audio: number;
  archive: number;
  executable: number;
  other: number;
}

/**
 * 单例模式：确保自动索引和 API 路由共享同一个 FileIndexer 实例
 * 否则进度查询会指向一个没有在扫描的空实例
 */
let fileServiceInstance: FileService | null = null

export class FileService {
  private fileIndexer: FileIndexer
  private contentIndexer: ContentIndexer
  private indexingWorker: ChildProcess | null = null
  private indexingState = {
    isIndexing: false,
    progress: 0,
    currentPath: '',
    currentFile: 0,
    totalFiles: 0,
    event: 'idle',
    timestamp: Date.now()
  } as any

  constructor() {
    this.fileIndexer = new FileIndexer()
    this.contentIndexer = new ContentIndexer()
  }

  static getInstance(): FileService {
    if (!fileServiceInstance) {
      fileServiceInstance = new FileService()
    }
    return fileServiceInstance
  }

  // 搜索文件
  async searchFiles(
    query: string,
    page: number,
    pageSize: number,
    options: {
      fileType?: string;
      minSize?: number;
      maxSize?: number;
      directoryPaths?: string[];
      directoryKeyword?: string;
    } = {}
  ): Promise<SearchResult> {
    const result = await fileSequelizeRepo.searchFiles(
      {
        name: query,
        extension: options.fileType,
        minSize: options.minSize,
        maxSize: options.maxSize,
        directoryPaths: options.directoryPaths,
        directoryKeyword: options.directoryKeyword,
      },
      { page, pageSize }
    )
    return {
      files: result.records.map((f: any) => ({
        id: Number(f.id),
        name: f.name,
        path: f.path,
        extension: f.extension || '',
        size: Number(f.size),
        created_time: formatDateTime(f.created_time),
        modified_time: formatDateTime(f.modified_time),
        accessed_time: formatDateTime(f.accessed_time),
        hash: f.hash || '',
        is_hidden: f.is_hidden,
        is_readonly: f.is_readonly,
        is_system: f.is_system,
        attributes: f.attributes || '',
      })),
      total: result.total,
      page,
      pageSize,
      totalPages: result.totalPages,
      currentPage: result.currentPage,
      success: true,
    }
  }

  // 按分类获取文件
  async getFilesByCategory(
    category: string,
    page: number,
    pageSize: number,
    directoryPaths?: string[],
    directoryKeyword?: string
  ): Promise<SearchResult> {
    const result = await fileSequelizeRepo.getFilesByCategory(
      category,
      { page, pageSize },
      directoryPaths,
      directoryKeyword
    )
    return {
      files: result.records.map((f: any) => ({
        id: Number(f.id),
        name: f.name,
        path: f.path,
        extension: f.extension || '',
        size: Number(f.size),
        created_time: formatDateTime(f.created_time),
        modified_time: formatDateTime(f.modified_time),
        accessed_time: formatDateTime(f.accessed_time),
        hash: f.hash || '',
        is_hidden: f.is_hidden,
        is_readonly: f.is_readonly,
        is_system: f.is_system,
        attributes: f.attributes || '',
      })),
      total: result.total,
      page,
      pageSize,
      totalPages: result.totalPages,
      currentPage: result.currentPage,
      success: true,
    }
  }

  async getDirectorySuggestions(keyword: string, limit: number): Promise<string[]> {
    return fileSequelizeRepo.getDirectorySuggestions(keyword)
  }

  // 搜索文件内容
  async searchFileContent(
    keyword: string,
    page: number,
    pageSize: number
  ): Promise<{
    results: Array<{
      id: number;
      name: string;
      path: string;
      extension: string;
      size: number;
      modified_time: string;
      contentPreview: string;
      matchCount: number;
    }>;
    totalPages: number;
    currentPage: number;
  }> {
    return this.contentIndexer.searchContent(keyword, page, pageSize)
  }

  // 获取内容索引统计
  async getContentIndexStats(): Promise<{
    totalFiles: number;
    indexedFiles: number;
    lastIndexed: string | null;
  }> {
    const stats = await fileContentSequelizeRepo.getContentIndexStats()
    return {
      totalFiles: stats.totalIndexed,
      indexedFiles: stats.totalWithContent,
      lastIndexed: stats.lastIndexedAt instanceof Date
        ? stats.lastIndexedAt.toISOString()
        : (stats.lastIndexedAt as string | null),
    }
  }

  // 获取文件统计
  async getFileCounts(): Promise<FileCounts> {
    const counts = await fileSequelizeRepo.getCountsByCategory()
    const other = Object.values(counts).reduce((sum, v) => sum + (v as number), 0) - (counts.all || 0)
    return { ...counts, other: Math.max(other, 0) } as FileCounts
  }

  // 开始索引 - 立即返回，在后台运行
  async startIndexing(paths: string[]): Promise<void> {
    if (this.indexingWorker) {
      throw new Error('Indexing already in progress')
    }

    const isTsRuntime = __filename.endsWith('.ts')
    // fileService.ts 在 src/services/ 下，workers 在 src/workers/ 下
    // __dirname = src/services，所以用 ../workers
    const workerPath = isTsRuntime
      ? path.join(__dirname, '../workers/indexingWorker.ts')
      : path.join(__dirname, '../workers/indexingWorker.js')

    const worker = fork(workerPath, [], {
      execPath: process.execPath,
      execArgv: isTsRuntime ? ['--require', 'tsx/cjs'] : []
    })

    this.indexingWorker = worker
    this.indexingState = {
      isIndexing: true,
      progress: 0,
      currentPath: '',
      currentFile: 0,
      totalFiles: 0,
      event: 'start',
      timestamp: Date.now()
    }
    publishIndexingProgress(this.indexingState)

    worker.on('message', async (payload: any) => {
      if (!payload || typeof payload !== 'object') return

      const nextState = {
        isIndexing: Boolean(payload.isIndexing),
        progress: Number(payload.progress) || 0,
        currentPath: String(payload.currentPath || ''),
        currentFile: Number(payload.currentFile) || 0,
        totalFiles: Number(payload.totalFiles) || 0,
        event: payload.type || payload.event || 'progress',
        timestamp: Date.now(),
        message: payload.message
      }
      this.indexingState = nextState
      publishIndexingProgress(nextState)

      if (payload.type === 'complete') {
        await this.refreshFileCounts()
      }
    })

    worker.on('exit', () => {
      this.indexingWorker = null
      if (this.indexingState.isIndexing) {
        this.indexingState = {
          ...this.indexingState,
          isIndexing: false,
          event: 'stop',
          timestamp: Date.now()
        }
        publishIndexingProgress(this.indexingState)
      }
    })

    worker.send({ type: 'start', paths })
  }

  // 停止索引
  async stopIndexing(): Promise<void> {
    if (this.indexingWorker) {
      this.indexingWorker.send({ type: 'stop' })
      this.indexingState = {
        ...this.indexingState,
        isIndexing: false,
        event: 'stop',
        timestamp: Date.now()
      }
      publishIndexingProgress(this.indexingState)
      return
    }
    this.fileIndexer.stopIndexing()
  }

  // 获取索引进度
  async getIndexingProgress() {
    if (this.indexingWorker) {
      return {
        isIndexing: this.indexingState.isIndexing,
        progress: this.indexingState.progress,
        currentPath: this.indexingState.currentPath,
        currentFile: this.indexingState.currentFile,
        totalFiles: this.indexingState.totalFiles
      }
    }
    return this.fileIndexer.getProgress()
  }

  // 重新加载排除规则（用于规则变更后立即影响后续扫描）
  async reloadExcludeRules(): Promise<void> {
    await this.fileIndexer.loadExcludeRules()
  }

  // 清除所有数据
  async clearAllData(): Promise<void> {
    console.log('[文件服务] 清空所有数据')
    await fileSequelizeRepo.clearAllData()
  }

  // 获取文件打开方式配置列表
  async getFileOpenConfigs(): Promise<Array<{
    extension: string;
    open_method: string;
    internal_viewer: string | null;
  }>> {
    const configs = await fileOpenConfigSequelizeRepo.findAll()
    return configs.map((c: any) => ({
      extension: c.extension,
      open_method: c.openWith || '',
      internal_viewer: c.internal_viewer,
    }))
  }

  // 获取单个文件类型的打开方式配置
  async getFileOpenConfig(extension: string): Promise<{
    open_method: string;
    internal_viewer: string | null;
  } | null> {
    const config = await fileOpenConfigSequelizeRepo.findByExtension(extension)
    if (!config) return null
    return {
      open_method: config.openWith || '',
      internal_viewer: config.internal_viewer || null,
    }
  }

  // 保存文件打开方式配置
  async saveFileOpenConfig(
    extension: string,
    openMethod: string,
    internalViewer: string | null
  ): Promise<void> {
    await fileOpenConfigSequelizeRepo.save({
      extension,
      openWith: openMethod,
    })
  }

  // 删除文件打开方式配置
  async deleteFileOpenConfig(extension: string): Promise<void> {
    await fileOpenConfigSequelizeRepo.deleteByExtension(extension)
  }

  async deleteFileById(id: number): Promise<boolean> {
    try {
      await fileSequelizeRepo.deleteFile(BigInt(id))
      return true
    } catch {
      return false
    }
  }

  // 打开文件
  async openFile(filePath: string): Promise<string> {
    try {
      // 先检查文件是否存在
      await fs.access(filePath)
      const content = await fs.readFile(filePath, 'utf-8')
      return content
    } catch (error: any) {
      console.error('[文件服务] 打开文件失败:', error)
      if (error.code === 'ENOENT') {
        throw new Error('文件不存在，可能已被删除或移动')
      }
      throw new Error('Failed to open file')
    }
  }

  // 保存文件
  async saveFile(filePath: string, content: string): Promise<void> {
    try {
      await fs.writeFile(filePath, content, 'utf-8')
    } catch (error) {
      console.error('[文件服务] 保存文件失败:', error)
      throw new Error('Failed to save file')
    }
  }

  // 获取图片文件 Buffer
  async getImageBuffer(filePath: string): Promise<Buffer> {
    try {
      const buffer = await fs.readFile(filePath)
      return buffer
    } catch (error) {
      console.error('[文件服务] 读取图片失败:', error)
      throw new Error('Failed to read image file')
    }
  }

  // 用系统默认程序打开文件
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
          console.error('[文件服务] 系统打开文件失败:', error)
        }
      })
    } catch (error) {
      console.error('[文件服务] 系统打开文件失败:', error)
      throw new Error('Failed to open file with system')
    }
  }

  // 解析 docx 文件内容为 HTML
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
      console.error('[文件服务] 解析 DOCX 失败:', error)
      throw new Error('Failed to parse docx file')
    }
  }

  private async refreshFileCounts(): Promise<void> {
    await this.getFileCounts()
  }
}
