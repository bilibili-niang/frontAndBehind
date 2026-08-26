/**
 * ResumeVersion Controller
 *
 * Story: ENG-102
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.2
 */

import { Context } from 'koa'
import { middlewares, responses, routeConfig } from 'koa-swagger-decorator'
import { ctxBody, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { headerParams } from '@/controller/common'
import { resumeVersionService } from '@/service/ResumeVersionService'
import { resumeService } from '@/service/ResumeService'
import { getCurrentUserId } from '@/utils'

class ResumeVersionController {
  @routeConfig({
    method: 'get',
    path: '/resume-version/list',
    summary: '简历版本列表',
    tags: ['简历', '版本'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async list(ctx: Context) {
    try {
      const resumeId = (ctx.query as any).resumeId as string
      const userId = getCurrentUserId(ctx)
      if (!userId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.UNAUTHORIZED, msg: '未登录', data: null })
        return
      }
      if (!resumeId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '缺少 resumeId', data: null })
        return
      }

      // 鉴权：仅本人简历的版本可查
      const resume = await resumeService.getResumeDetail(resumeId, userId)
      if (!resume) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.NOT_FOUND, msg: '简历不存在或无权访问', data: null })
        return
      }

      const list = await resumeVersionService.listByResumeId(resumeId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '查询成功', data: { records: list, total: list.length } })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: err.message || '查询失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/resume-version/rollback/:versionId',
    summary: '回滚到指定版本',
    tags: ['简历', '版本'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async rollback(ctx: Context) {
    try {
      const versionId = ctx.params.versionId
      const userId = getCurrentUserId(ctx)
      if (!versionId || !userId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '参数错误', data: null })
        return
      }
      const result = await resumeVersionService.rollback(versionId.toString(), userId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '回滚成功', data: result })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('不存在') ? ResponseCode.NOT_FOUND : ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: status, msg: err.message || '回滚失败', data: null })
    }
  }
}

export { ResumeVersionController }
export const resumeVersionController = new ResumeVersionController()