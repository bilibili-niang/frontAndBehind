/**
 * 文件共享控制器
 * 提供局域网文件共享相关接口
 */

import {
  routeConfig,
  responses,
  z
} from 'koa-swagger-decorator'
import { OkRes } from '../common/responseType'
import { Context } from 'koa'
import { fileShareService } from '../../services/fileShareService'
import { chunkUploadService } from '../../services/chunkUploadService'

class FileShareController {
  /**
   * 获取共享文件列表
   */
  @routeConfig({
    method: 'get',
    path: '/file-share/list',
    summary: '获取共享文件列表',
    tags: ['file-share']
  })
  @responses(OkRes)
  async getFileList(ctx: Context) {
    const result = await fileShareService.getFileList()
    ctx.body = {
      success: true,
      data: {
        records: result.files,
        total: result.files.length,
        current: 1,
        size: 20
      },
      folder: result.folder
    }
  }

  /**
   * 获取访问信息
   */
  @routeConfig({
    method: 'get',
    path: '/file-share/access-info',
    summary: '获取共享访问信息',
    tags: ['file-share']
  })
  @responses(OkRes)
  async getAccessInfo(ctx: Context) {
    const info = await fileShareService.getAccessInfo()
    ctx.body = {
      success: true,
      ...info
    }
  }

  /**
   * 上传文件
   */
  @routeConfig({
    method: 'post',
    path: '/file-share/upload',
    summary: '上传共享文件',
    tags: ['file-share']
  })
  async uploadFile(ctx: Context) {
    // @koa/multer 把文件放在 ctx.file 和 ctx.req.file
    const file = ctx.file || (ctx.req as any).file
    if (!file) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'No file uploaded'
      }
      return
    }

    try {
      const fileName = file.originalname || file.fieldname || 'unknown'
      const fileBuffer = file.buffer
      const result = await fileShareService.uploadFile(fileName, fileBuffer)

      ctx.body = {
        success: true,
        file: result
      }
    } catch (error) {
      ctx.status = 500
      ctx.body = {
        success: false,
        error: 'Upload failed'
      }
    }
  }

  /**
   * 上传单个分片
   */
  @routeConfig({
    method: 'post',
    path: '/file-share/upload/chunk',
    summary: '上传文件分片',
    tags: ['file-share']
  })
  async uploadChunk(ctx: Context) {
    const file = ctx.file || (ctx.req as any).file
    if (!file?.buffer) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'No chunk uploaded'
      }
      return
    }

    try {
      const payload = chunkUploadService.normalizePayload({
        ...((ctx.req as any)?.body || {}),
        mimeType: file.mimetype || (ctx.req as any)?.body?.mimeType
      })
      const result = await chunkUploadService.saveChunk(file.buffer, payload)
      ctx.body = {
        success: true,
        data: {
          fileId: result.fileId,
          fileName: result.fileName,
          chunks: result.chunks,
          uploadedChunks: result.uploadedChunks,
          progress: result.chunks > 0 ? Number(((result.uploadedChunks.length / result.chunks) * 100).toFixed(2)) : 0
        }
      }
    } catch (error: any) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: error?.message || 'Chunk upload failed'
      }
    }
  }

  /**
   * 获取分片上传状态
   */
  @routeConfig({
    method: 'get',
    path: '/file-share/upload/status',
    summary: '获取分片上传状态',
    tags: ['file-share']
  })
  async getUploadStatus(ctx: Context) {
    const fileId = String(ctx.query.fileId || '')
    if (!fileId) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'fileId is required'
      }
      return
    }

    const status = await chunkUploadService.getStatus(fileId)
    ctx.body = {
      success: true,
      data: status || {
        fileId,
        uploadedChunks: [],
        chunks: 0
      }
    }
  }

  /**
   * 合并上传分片
   */
  @routeConfig({
    method: 'post',
    path: '/file-share/upload/merge',
    summary: '合并文件分片',
    tags: ['file-share']
  })
  async mergeUploadChunks(ctx: Context, args: any) {
    const body = args.body || (ctx.request as any).body || {}
    const fileId = String(body.fileId || '')
    const fileName = String(body.fileName || '')
    const chunks = Number(body.chunks || 0)
    const fileSize = Number(body.fileSize || 0)

    if (!fileId || !fileName || !Number.isInteger(chunks) || chunks <= 0) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'fileId, fileName and chunks are required'
      }
      return
    }

    try {
      const file = await chunkUploadService.mergeChunks(fileId, fileName, chunks, fileSize)
      ctx.body = {
        success: true,
        file
      }
    } catch (error: any) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: error?.message || 'Merge chunks failed'
      }
    }
  }

  /**
   * 取消分片上传
   */
  @routeConfig({
    method: 'delete',
    path: '/file-share/upload/cancel',
    summary: '取消分片上传',
    tags: ['file-share']
  })
  async cancelUpload(ctx: Context) {
    const fileId = String(ctx.query.fileId || '')
    if (!fileId) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'fileId is required'
      }
      return
    }

    await chunkUploadService.cancelUpload(fileId)
    ctx.body = {
      success: true,
      message: 'Upload cancelled'
    }
  }

  /**
   * 删除文件
   */
  @routeConfig({
    method: 'delete',
    path: '/file-share/delete/{filename}',
    summary: '删除共享文件',
    tags: ['file-share']
  })
  @responses(OkRes)
  async deleteFile(ctx: Context) {
    const filename = decodeURIComponent(String((ctx.params as any)?.filename || ''))
    if (!filename) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'filename is required'
      }
      return
    }

    const success = await fileShareService.deleteFile(filename)
    ctx.body = {
      success,
      message: success ? 'File deleted' : 'File not found'
    }
  }

  /**
   * 下载文件
   */
  @routeConfig({
    method: 'get',
    path: '/file-share/download/{filename}',
    summary: '下载共享文件',
    tags: ['file-share']
  })
  async downloadFile(ctx: Context) {
    const filename = decodeURIComponent(String((ctx.params as any)?.filename || ''))
    if (!filename) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'filename is required'
      }
      return
    }

    const content = await fileShareService.getFileContent(filename)
    if (!content) {
      ctx.status = 404
      ctx.body = {
        success: false,
        error: 'File not found'
      }
      return
    }

    const ext = filename.split('.').pop()?.toLowerCase() || ''
    const mimeTypes: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'pdf': 'application/pdf',
      'zip': 'application/zip',
      'mp4': 'video/mp4',
      'mp3': 'audio/mpeg',
      'txt': 'text/plain',
      'json': 'application/json'
    }

    ctx.set('Content-Type', mimeTypes[ext] || 'application/octet-stream')
    ctx.set('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
    ctx.body = content
  }

  /**
   * 获取文本记录列表（暂用文件列表模拟）
   */
  @routeConfig({
    method: 'get',
    path: '/file-share/text-records',
    summary: '获取文本记录列表',
    tags: ['file-share']
  })
  @responses(OkRes)
  async getTextRecords(ctx: Context) {
    const result = await fileShareService.getFileList()
    const textRecords = result.files.filter(f => f.type === 'text')
    ctx.body = {
      success: true,
      records: textRecords
    }
  }

  /**
   * 创建文本记录
   */
  @routeConfig({
    method: 'post',
    path: '/file-share/text-records',
    summary: '创建文本记录',
    tags: ['file-share']
  })
  async createTextRecord(ctx: Context, args: any) {
    const { displayName, content } = args.body || {}
    if (!displayName || content === undefined) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'displayName and content are required'
      }
      return
    }

    try {
      const result = await fileShareService.createTextRecord(displayName, content)
      ctx.body = {
        success: true,
        record: result
      }
    } catch (error) {
      ctx.status = 500
      ctx.body = {
        success: false,
        error: 'Failed to create text record'
      }
    }
  }

  /**
   * 更新文本记录
   */
  @routeConfig({
    method: 'put',
    path: '/file-share/text-records/{id}',
    summary: '更新文本记录',
    tags: ['file-share']
  })
  async updateTextRecord(ctx: Context, args: any) {
    const id = String((ctx.params as any)?.id || '')
    const { displayName, content } = args.body || {}

    if (!content && displayName === undefined) {
      ctx.status = 400
      ctx.body = {
        success: false,
        error: 'displayName or content is required'
      }
      return
    }

    try {
      const result = await fileShareService.updateTextRecord(id, displayName, content)
      if (!result) {
        ctx.status = 404
        ctx.body = {
          success: false,
          error: 'Record not found'
        }
        return
      }
      ctx.body = {
        success: true,
        record: result
      }
    } catch (error) {
      ctx.status = 500
      ctx.body = {
        success: false,
        error: 'Failed to update text record'
      }
    }
  }

  /**
   * 删除文本记录
   */
  @routeConfig({
    method: 'delete',
    path: '/file-share/text-records/{id}',
    summary: '删除文本记录',
    tags: ['file-share']
  })
  @responses(OkRes)
  async deleteTextRecord(ctx: Context) {
    const id = String((ctx.params as any)?.id || '')

    try {
      const success = await fileShareService.deleteRecord(id)
      if (!success) {
        ctx.status = 404
        ctx.body = {
          success: false,
          error: 'Record not found'
        }
        return
      }
      ctx.body = {
        success: true,
        message: 'Record deleted'
      }
    } catch (error) {
      ctx.status = 500
      ctx.body = {
        success: false,
        error: 'Failed to delete text record'
      }
    }
  }
}

export { FileShareController }
