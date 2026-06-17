import { Context } from 'koa'
import { body, routeConfig, z } from 'koa-swagger-decorator'
import { ctxBody } from '@behind/utils'
import { uploadService, KoaBodyFile } from '@/service/UploadService'
import { getErrorMessage } from '@/types/controller'

/**
 * 文件上传请求类型扩展
 */
type RequestWithFiles = Context['request'] & {
  files?: {
    file?: KoaBodyFile | KoaBodyFile[]
    image?: KoaBodyFile | KoaBodyFile[]
    files?: KoaBodyFile | KoaBodyFile[]
  }
}

/**
 * 上传控制器
 * 只负责：接收请求、调用 Service、返回响应
 */
class UploadController {
  /**
   * 单文件上传（图片优先）
   */
  @routeConfig({
    method: 'post',
    path: '/upload/image',
    summary: '单文件上传（图片优先）',
    tags: ['系统', '上传']
  })
  @body(z.object({}))
  async uploadImage(ctx: Context) {
    try {
      const request = ctx.request as RequestWithFiles
      const files = request.files || {}
      console.log('[Upload DEBUG] files keys:', Object.keys(files), 'file:', files.file, 'image:', files.image)
      const file: KoaBodyFile | KoaBodyFile[] | undefined = files.file || files.image
      const target: KoaBodyFile | undefined = Array.isArray(file) ? file[0] : file

      if (!target || !(target.filepath || target.path)) {
        console.log('[Upload DEBUG] No file received. target:', target)
        ctx.body = ctxBody({ success: false, code: 400, msg: '未接收到文件，请使用字段名 file', data: null })
        return
      }

      console.log('[Upload DEBUG] target.filepath:', target.filepath, 'target.path:', target.path)
      const result = uploadService.processSingleFile(target, ctx)
      console.log('[Upload DEBUG] result:', JSON.stringify(result))

      ctx.body = ctxBody({
        success: true,
        code: 200,
        msg: '上传成功',
        data: result
      })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: 500, msg: '上传失败', data: getErrorMessage(e) })
    }
  }

  /**
   * 批量上传文件
   */
  @routeConfig({
    method: 'post',
    path: '/upload/batch',
    summary: '批量上传文件',
    tags: ['系统', '上传']
  })
  async uploadBatch(ctx: Context) {
    try {
      const request = ctx.request as RequestWithFiles
      const files = request.files || {}
      const list: KoaBodyFile | KoaBodyFile[] | undefined = files.files || files.file
      const arr: KoaBodyFile[] = Array.isArray(list) ? list : list ? [list] : []

      const result = uploadService.processBatchFiles(arr, ctx)

      if (result.length === 0) {
        ctx.body = ctxBody({ success: false, code: 400, msg: '未接收到文件数组，请使用字段名 files', data: null })
        return
      }

      ctx.body = ctxBody({ success: true, code: 200, msg: '批量上传成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: 500, msg: '批量上传失败', data: getErrorMessage(e) })
    }
  }

  /**
   * 兼容老路径：单文件上传
   */
  @routeConfig({
    method: 'post',
    path: '/null-cornerstone-system/upload/image',
    summary: '兼容路径：单文件上传',
    tags: ['系统', '兼容']
  })
  async legacyImage(ctx: Context) {
    return this.uploadImage(ctx)
  }

  /**
   * 兼容老路径：批量上传
   */
  @routeConfig({
    method: 'post',
    path: '/null-cornerstone-system/upload/batch',
    summary: '兼容路径：批量上传',
    tags: ['系统', '兼容']
  })
  async legacyBatch(ctx: Context) {
    return this.uploadBatch(ctx)
  }
}

export { UploadController }
