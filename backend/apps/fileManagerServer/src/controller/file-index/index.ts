import {
  routeConfig,
  responses,
  body,
  z
} from 'koa-swagger-decorator'
import { OkRes } from '../common/responseType'
import { Context } from 'koa'
import {
  normalizePaginationQuery
} from '@behind/common'
import {
  FileService
} from '../../services/fileService'
import {
  HistoryService
} from '../../services/historyService'
import {
  ThumbnailService
} from '../../services/thumbnailService'
import { getAvailableDrives } from '../../utils/drives'
import fs from 'fs'
import path from 'path'

/**
 * 文件索引域控制器
 * 涵盖：文件检索、分类浏览、目录树、文件打开/保存/解析
 *
 * 注意：文件索引现在由 Everything 实时维护，不再需要手动扫描。
 */
class FileIndexController {
  private fileService = FileService.getInstance()
  private historyService = new HistoryService()
  private thumbnailService = ThumbnailService.getInstance()

  /** 获取文件分类计数 */
  @routeConfig({
    method: 'get',
    path: '/files/counts',
    summary: '获取文件分类计数',
    tags: ['files']
  })
  @responses(OkRes)
  async getFileCounts(ctx: Context) {
    const data = await this.fileService.getFileCounts()
    ctx.body = { success: true, data }
  }

  /** 文件检索 */
  @routeConfig({
    method: 'get',
    path: '/files/search',
    summary: '文件检索',
    tags: ['files']
  })
  @responses(OkRes)
  async searchFiles(ctx: Context) {
    const {
      query = '',
      page = '1',
      pageSize = '50',
      fileType,
      extensions,
      minSize,
      maxSize,
      directoryPaths,
      directoryKeyword,
      descs,
      ascs
    } = ctx.query as any
    const pg = normalizePaginationQuery(page, pageSize, 50)
    const options: any = {}
    if (fileType) options.fileType = String(fileType)
    if (extensions) options.extensions = String(extensions).split(',').filter(Boolean)
    if (minSize) options.minSize = parseInt(String(minSize), 10) * 1024 * 1024
    if (maxSize) options.maxSize = parseInt(String(maxSize), 10) * 1024 * 1024
    if (directoryPaths) {
      const raw = (ctx.request as any)?.body?.directoryPaths || directoryPaths
      const parsed = (Array.isArray(raw) ? raw : String(raw).split('||')).map((item: string) => String(item).trim())
                                                                                 .filter(Boolean)
      if (parsed.length > 0) options.directoryPaths = parsed
    }
    if (directoryKeyword) options.directoryKeyword = String(directoryKeyword).trim()
    const result = await this.fileService.searchFiles(String(query || ''), pg.page, pg.pageSize, options)
    ctx.body = {
      success: true,
      data: {
        records: result.files || [],
        total: result.total || 0,
        current: pg.page,
        size: pg.pageSize
      }
    }
  }

  /** 按分类获取文件 */
  @routeConfig({
    method: 'get',
    path: '/files/category/{category}',
    summary: '按分类获取文件',
    tags: ['files']
  })
  @responses(OkRes)
  async getFilesByCategory(ctx: Context) {
    const category = String((ctx.params as any)?.category || '')
    if (!category) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'category is required'
      }
      return
    }
    const {
      page = '1',
      pageSize = '50',
      directoryPaths,
      directoryKeyword
    } = ctx.query as any
    const pg = normalizePaginationQuery(page, pageSize, 50)
    const dirs = directoryPaths ? String(directoryPaths).split('||').map((item: string) => item.trim())
                                                        .filter(Boolean) : undefined
    const data = await this.fileService.getFilesByCategory(category, pg.page, pg.pageSize, dirs, directoryKeyword ? String(directoryKeyword) : undefined)
    ctx.body = { success: true, data }
  }

  /** 获取目录建议 */
  @routeConfig({
    method: 'get',
    path: '/files/directories',
    summary: '获取目录建议',
    tags: ['files']
  })
  @responses(OkRes)
  async getDirectorySuggestions(ctx: Context) {
    const {
      keyword = '',
      limit = '100'
    } = ctx.query as any
    const data = await this.fileService.getDirectorySuggestions(String(keyword), parseInt(String(limit), 10) || 100)
    ctx.body = { success: true, data }
  }

  /** 获取可用磁盘列表 */
  @routeConfig({
    method: 'get',
    path: '/files/drives',
    summary: '获取可用磁盘列表',
    tags: ['files']
  })
  @responses(OkRes)
  async getDrives(ctx: Context) {
    const drives = getAvailableDrives()
    ctx.body = { success: true, data: { drives } }
  }

  /** 获取目录树节点 */
  @routeConfig({
    method: 'get',
    path: '/files/directory-tree',
    summary: '获取目录树节点',
    tags: ['files']
  })
  @responses(OkRes)
  async getDirectoryTree(ctx: Context) {
    const parent = String(ctx.query.parent || '').trim()
    if (!parent) {
      const drives = getAvailableDrives()
      const nodes = drives.map((drive: string) => ({
        label: drive,
        value: drive,
        path: drive,
        isLeaf: false
      }))
      ctx.body = { success: true, data: { nodes } }
      return
    }
    const normalizedParent = parent.length === 2 && parent[1] === ':' ? `${parent}\\` : parent
    const dirents = fs.readdirSync(normalizedParent, { withFileTypes: true })
    const nodes = dirents
      .filter((entry: fs.Dirent) => entry.isDirectory())
      .map((entry: fs.Dirent) => {
        const fullPath = path.join(normalizedParent, entry.name)
        return {
          label: entry.name,
          value: fullPath,
          path: fullPath,
          isLeaf: false
        }
      })
      .sort((a: any, b: any) => a.label.localeCompare(b.label, 'zh-CN'))
      .slice(0, 300)
    ctx.body = { success: true, data: { nodes } }
  }

  /** 获取 Everything 索引状态 */
  @routeConfig({
    method: 'get',
    path: '/files/index/status',
    summary: '获取 Everything 索引状态',
    tags: ['files']
  })
  @responses(OkRes)
  async getIndexStatus(ctx: Context) {
    const data = await this.fileService.getEverythingStatus()
    ctx.body = { success: true, data }
  }

  /** 获取搜索历史 */
  @routeConfig({
    method: 'get',
    path: '/files/search/history',
    summary: '获取搜索历史',
    tags: ['files']
  })
  @responses(OkRes)
  async getSearchHistory(ctx: Context) {
    const limit = parseInt(String(ctx.query.limit || '10'), 10) || 10
    const result = await this.historyService.getSearchHistory(limit)

    ctx.body = {
      success: true,
      data: { history: result }
    }
  }

  /** 新增搜索历史 */
  @routeConfig({
    method: 'post',
    path: '/files/search/history',
    summary: '新增搜索历史',
    tags: ['files']
  })
  @body(z.object({
    query: z.string(),
    searchType: z.string().optional()
  }))
  @responses(OkRes)
  async saveSearchHistory(ctx: Context, args: any) {
    const { query, searchType } = args.body || {}
    if (!query) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'query is required'
      }
      return
    }
    await this.historyService.saveSearchHistory(query, searchType || 'filename', 0)
    ctx.body = { success: true }
  }

  /** 删除搜索历史 */
  @routeConfig({
    method: 'delete',
    path: '/files/search/history/{id}',
    summary: '删除搜索历史',
    tags: ['files']
  })
  @responses(OkRes)
  async deleteSearchHistory(ctx: Context) {
    const id = parseInt(String((ctx.params as any)?.id), 10)
    await this.historyService.deleteSearchHistory(id)
    ctx.body = { success: true }
  }

  /** 打开文件 */
  @routeConfig({
    method: 'post',
    path: '/files/open',
    summary: '打开文件',
    tags: ['files']
  })
  @body(z.object({ filePath: z.string() }))
  @responses(OkRes)
  async openFile(ctx: Context, args: any) {
    const { filePath } = args.body || {}
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'filePath is required'
      }
      return
    }
    const content = await this.fileService.openFile(filePath)
    ctx.body = { success: true, data: { content } }
  }

  /** 获取文件内容 */
  @routeConfig({
    method: 'get',
    path: '/files/content',
    summary: '获取文件内容',
    tags: ['files']
  })
  @responses(OkRes)
  async getFileContent(ctx: Context) {
    const filePath = String(ctx.query.path || '')
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'path is required'
      }
      return
    }
    const stats = fs.statSync(filePath)
    const content = await this.fileService.openFile(filePath)
    ctx.body = {
      success: true,
      data: { content, size: stats.size }
    }
  }

  /** 解析 docx 文件 */
  @routeConfig({
    method: 'post',
    path: '/files/parse-docx',
    summary: '解析docx文件',
    tags: ['files']
  })
  @body(z.object({ filePath: z.string() }))
  @responses(OkRes)
  async parseDocx(ctx: Context, args: any) {
    const { filePath } = args.body || {}
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'filePath is required'
      }
      return
    }
    const result = await this.fileService.parseDocx(filePath)
    ctx.body = {
      success: true,
      data: { html: result.html, text: result.text }
    }
  }

  /** 保存文件 */
  @routeConfig({
    method: 'post',
    path: '/files/save',
    summary: '保存文件',
    tags: ['files']
  })
  @body(z.object({
    filePath: z.string(),
    content: z.string()
  }))
  @responses(OkRes)
  async saveFile(ctx: Context, args: any) {
    const { filePath, content } = args.body || {}
    if (!filePath || content === undefined) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'filePath and content are required'
      }
      return
    }
    await this.fileService.saveFile(filePath, content)
    ctx.body = {
      success: true,
      message: 'File saved'
    }
  }

  /** 获取图片资源 */
  @routeConfig({
    method: 'post',
    path: '/files/image',
    summary: '获取图片资源',
    tags: ['files']
  })
  @body(z.object({ filePath: z.string() }))
  async getImage(ctx: Context, args: any) {
    const { filePath } = args.body || {}
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'filePath is required'
      }
      return
    }
    const imageBuffer = await this.fileService.getImageBuffer(filePath)
    const ext = filePath.split('.').pop()?.toLowerCase()
    const mimeTypes: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      gif: 'image/gif',
      bmp: 'image/bmp',
      webp: 'image/webp',
      svg: 'image/svg+xml'
    }
    const contentType = mimeTypes[ext || ''] || 'application/octet-stream'
    ctx.set('Content-Type', contentType)
    ctx.body = imageBuffer
  }

  /** 系统打开文件 */
  @routeConfig({
    method: 'post',
    path: '/files/open-system',
    summary: '系统打开文件',
    tags: ['files']
  })
  @body(z.object({ filePath: z.string() }))
  @responses(OkRes)
  async openWithSystem(ctx: Context, args: any) {
    const { filePath } = args.body || {}
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'filePath is required'
      }
      return
    }
    await this.fileService.openWithSystem(filePath)
    ctx.body = {
      success: true,
      message: 'File opened with system default'
    }
  }

  /** 计算文件 MD5 哈希 */
  @routeConfig({
    method: 'post',
    path: '/files/hash',
    summary: '计算文件 MD5 哈希',
    tags: ['files']
  })
  @body(z.object({ filePath: z.string() }))
  @responses(OkRes)
  async calculateHash(ctx: Context, args: any) {
    const { filePath } = args.body || {}
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'filePath is required'
      }
      return
    }
    const hash = await this.fileService.calculateHash(filePath)
    ctx.body = { success: true, data: { hash } }
  }

  /** 获取媒体流 */
  @routeConfig({
    method: 'get',
    path: '/files/media',
    summary: '获取媒体流',
    tags: ['files']
  })
  async getMediaStream(ctx: Context) {
    const filePath = String(ctx.query.path || '')
    if (!filePath) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'path is required'
      }
      return
    }
    if (!fs.existsSync(filePath)) {
      ctx.status = 404
      ctx.body = {
        success: false,
        error: 'File not found'
      }
      return
    }
    const stat = fs.statSync(filePath)
    const fileSize = stat.size
    const ext = path.extname(filePath).toLowerCase()
    const mimeTypes: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.avi': 'video/x-msvideo',
      '.mkv': 'video/x-matroska',
      '.mov': 'video/quicktime',
      '.wmv': 'video/x-ms-wmv',
      '.flv': 'video/x-flv',
      '.webm': 'video/webm',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.flac': 'audio/flac',
      '.aac': 'audio/aac',
      '.ogg': 'audio/ogg',
      '.wma': 'audio/x-ms-wma',
      '.m4a': 'audio/mp4'
    }
    const contentType = mimeTypes[ext] || 'application/octet-stream'
    const range = ctx.header.range
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-')
      const start = parseInt(parts[0], 10)
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1
      const chunkSize = end - start + 1
      ctx.set('Content-Range', `bytes ${start}-${end}/${fileSize}`)
      ctx.set('Accept-Ranges', 'bytes')
      ctx.set('Content-Length', String(chunkSize))
      ctx.set('Content-Type', contentType)
      ctx.status = 206
      const stream = fs.createReadStream(filePath, {
        start,
        end
      })
      ctx.body = stream
    } else {
      ctx.set('Content-Length', String(fileSize))
      ctx.set('Content-Type', contentType)
      ctx.set('Accept-Ranges', 'bytes')
      const stream = fs.createReadStream(filePath)
      ctx.body = stream
    }
  }

  /** 获取文件打开配置列表 */
  @routeConfig({
    method: 'get',
    path: '/files/open-configs',
    summary: '获取文件打开配置列表',
    tags: ['files']
  })
  @responses(OkRes)
  async getFileOpenConfigs(ctx: Context) {
    const configs = await this.fileService.getFileOpenConfigs()
    ctx.body = { success: true, data: { configs } }
  }

  /** 获取文件打开配置 */
  @routeConfig({
    method: 'get',
    path: '/files/open-config/{extension}',
    summary: '获取文件打开配置',
    tags: ['files']
  })
  @responses(OkRes)
  async getFileOpenConfig(ctx: Context) {
    const extension = String((ctx.params as any)?.extension || '')
    const config = await this.fileService.getFileOpenConfig(extension)
    ctx.body = { success: true, data: { config } }
  }

  /** 保存文件打开配置 */
  @routeConfig({
    method: 'post',
    path: '/files/open-config',
    summary: '保存文件打开配置',
    tags: ['files']
  })
  @body(z.object({
    extension: z.string(),
    openMethod: z.string(),
    internalViewer: z.boolean().optional()
  }))
  @responses(OkRes)
  async saveFileOpenConfig(ctx: Context, args: any) {
    const {
      extension,
      openMethod,
      internalViewer
    } = args.body || {}
    if (!extension || !openMethod) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'Extension and openMethod are required'
      }
      return
    }
    await this.fileService.saveFileOpenConfig(extension, openMethod, internalViewer)
    ctx.body = {
      success: true,
      message: 'Config saved'
    }
  }

  /** 删除文件打开配置 */
  @routeConfig({
    method: 'delete',
    path: '/files/open-config/{extension}',
    summary: '删除文件打开配置',
    tags: ['files']
  })
  @responses(OkRes)
  async deleteFileOpenConfig(ctx: Context) {
    const extension = String((ctx.params as any)?.extension || '')
    await this.fileService.deleteFileOpenConfig(extension)
    ctx.body = {
      success: true,
      message: 'Config deleted'
    }
  }

  /** 按分类获取文件(兼容query参数) */
  @routeConfig({
    method: 'get',
    path: '/files/category',
    summary: '按分类获取文件(兼容query参数)',
    tags: ['files']
  })
  @responses(OkRes)
  async getFilesByCategoryAlias(ctx: Context) {
    const category = String((ctx.query as any)?.category || '')
    if (!category) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'category is required'
      }
      return
    }
    const {
      page = '1',
      pageSize = '50',
      directoryPaths,
      directoryKeyword
    } = ctx.query as any
    const pg = normalizePaginationQuery(page, pageSize, 50)
    const dirs = directoryPaths ? String(directoryPaths).split('||').map((item: string) => item.trim())
                                                        .filter(Boolean) : undefined
    const data = await this.fileService.getFilesByCategory(category, pg.page, pg.pageSize, dirs, directoryKeyword ? String(directoryKeyword) : undefined)
    ctx.body = { success: true, data }
  }

  /** 获取文件缩略图 */
  @routeConfig({
    method: 'get',
    path: '/files/thumbnail/{id}',
    summary: '获取文件缩略图',
    tags: ['files']
  })
  async getThumbnail(ctx: Context) {
    const id = parseInt(String((ctx.params as any)?.id), 10)
    if (!id) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'Invalid id'
      }
      return
    }

    const thumbnailInfo = await this.thumbnailService.getThumbnailById(id)
    if (!thumbnailInfo) {
      ctx.status = 404
      ctx.body = {
        success: false,
        error: 'Thumbnail not found'
      }
      return
    }

    ctx.body = {
      success: true,
      data: thumbnailInfo
    }
  }

  /** 获取缩略图图片内容 */
  @routeConfig({
    method: 'get',
    path: '/files/thumbnail/{id}/image',
    summary: '获取缩略图图片内容',
    tags: ['files']
  })
  async getThumbnailImage(ctx: Context) {
    const id = parseInt(String((ctx.params as any)?.id), 10)
    if (!id) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'Invalid id'
      }
      return
    }

    const buffer = await this.thumbnailService.getThumbnailBufferById(id)
    if (!buffer) {
      ctx.status = 404
      ctx.body = {
        success: false,
        error: 'Thumbnail not found'
      }
      return
    }

    ctx.set('Content-Type', 'image/webp')
    ctx.body = buffer
  }

  /** 获取缩略图统计信息 */
  @routeConfig({
    method: 'get',
    path: '/files/thumbnail/stats',
    summary: '获取缩略图统计信息',
    tags: ['files']
  })
  async getThumbnailStats(ctx: Context) {
    const stats = await this.thumbnailService.getStats()
    ctx.body = {
      success: true,
      data: stats
    }
  }

  /** 检查文件是否为媒体文件 */
  @routeConfig({
    method: 'get',
    path: '/files/is-media/{extension}',
    summary: '检查文件是否为媒体文件',
    tags: ['files']
  })
  async isMediaFile(ctx: Context) {
    const extension = String((ctx.params as any)?.extension || '')
    if (!extension) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'extension is required'
      }
      return
    }

    const isMedia = this.thumbnailService.isMediaFile(extension)
    const isImage = this.thumbnailService.isImageFile(extension)
    const isVideo = this.thumbnailService.isVideoFile(extension)

    ctx.body = {
      success: true,
      data: {
        isMedia,
        isImage,
        isVideo
      }
    }
  }
}

export { FileIndexController }
