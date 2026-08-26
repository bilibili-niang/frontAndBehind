/**
 * ResumeAttachment Controller
 *
 * Story: ENG-103
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.3
 *
 * 上传采用 multipart/form-data，字段名：file
 * 上传目录：upload/resume/（kaBody formidable.uploadDir 的子目录）
 */

import { Context } from 'koa'
import { middlewares, responses, routeConfig } from 'koa-swagger-decorator'
import path from 'path'
import fs from 'fs'
import { ctxBody, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { headerParams } from '@/controller/common'
import { resumeAttachmentService } from '@/service/ResumeAttachmentService'
import { resumeService } from '@/service/ResumeService'
import { getCurrentUserId } from '@/utils'

const UPLOAD_ROOT = path.join(process.cwd(), 'upload', 'resume')

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true })
  }
}

class ResumeAttachmentController {
  @routeConfig({
    method: 'post',
    path: '/resume-attachment/upload',
    summary: '上传简历附件',
    tags: ['简历', '附件'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async upload(ctx: Context) {
    try {
      ensureUploadDir()
      const userId = getCurrentUserId(ctx)
      if (!userId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.UNAUTHORIZED, msg: '未登录', data: null })
        return
      }

      const resumeId = (ctx.request.body as any)?.resumeId as string
      const file: any = (ctx.request as any).file
      const files: any[] = (ctx.request as any).files
      const f = file || (files && files[0])

      if (!resumeId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '缺少 resumeId', data: null })
        return
      }
      if (!f) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '未收到文件', data: null })
        return
      }

      // koa-body 已写到 formidable.uploadDir；fileUrl 用 /static/.. 形式映射
      const fileName = f.name || path.basename(f.path || '')
      const fileUrl = `/upload/resume/${path.basename(f.path || '')}`
      const result = await resumeAttachmentService.upload({
        resumeId,
        fileName,
        fileUrl,
        mimeType: f.type || 'application/octet-stream',
        size: Number(f.size || 0),
        uploadedBy: userId
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '上传成功', data: result })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('不存在') ? ResponseCode.NOT_FOUND
        : err.message?.includes('超过') ? ResponseCode.PAYLOAD_TOO_LARGE
          : err.message?.includes('不支持') ? ResponseCode.UNSUPPORTED_MEDIA_TYPE
            : ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: status, msg: err.message || '上传失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/resume-attachment/list',
    summary: '简历附件列表',
    tags: ['简历', '附件'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async list(ctx: Context) {
    try {
      const userId = getCurrentUserId(ctx)
      const resumeId = (ctx.query as any).resumeId as string
      if (!userId || !resumeId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '参数错误', data: null })
        return
      }
      const list = await resumeAttachmentService.list(resumeId, userId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '查询成功', data: { records: list, total: list.length } })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('不存在') ? ResponseCode.NOT_FOUND : ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: status, msg: err.message || '查询失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/resume-attachment/delete/:id',
    summary: '删除简历附件',
    tags: ['简历', '附件'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async remove(ctx: Context) {
    try {
      const userId = getCurrentUserId(ctx)
      const id = ctx.params.id
      if (!userId || !id) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '参数错误', data: null })
        return
      }
      await resumeAttachmentService.remove(id.toString(), userId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除成功', data: null })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('不存在') ? ResponseCode.NOT_FOUND : err.message?.includes('无权') ? ResponseCode.FORBIDDEN : ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: status, msg: err.message || '删除失败', data: null })
    }
  }
}

export { ResumeAttachmentController }
export const resumeAttachmentController = new ResumeAttachmentController()