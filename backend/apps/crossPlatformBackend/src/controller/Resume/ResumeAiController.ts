/**
 * ResumeAI Controller
 *
 * Story: ENG-104
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.4
 */

import { Context } from 'koa'
import { middlewares, routeConfig } from 'koa-swagger-decorator'
import { ctxBody } from '@behind/utils'
import { jwtMust } from '@/middleware'
import { headerParams } from '@/controller/common'
import { resumeService } from '@/service/ResumeService'
import { getAiSummaryProvider } from '@/service/ai'
import { getCurrentUserId } from '@/utils'

class ResumeAiController {
  @routeConfig({
    method: 'post',
    path: '/resume-ai/summary/:id',
    summary: '生成简历 AI 摘要',
    tags: ['简历', 'AI'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async summary(ctx: Context) {
    try {
      const userId = getCurrentUserId(ctx)
      const id = ctx.params.id
      if (!userId || !id) {
        ctx.body = ctxBody({ success: false, code: 400, msg: '参数错误', data: null })
        return
      }

      const resume = await resumeService.getResumeDetail(id.toString(), userId)
      if (!resume) {
        ctx.body = ctxBody({ success: false, code: 404, msg: '简历不存在或无权访问', data: null })
        return
      }

      const provider = getAiSummaryProvider()
      const result = await provider.summarize({
        title: (resume as any).title || null,
        data: (resume as any).data || null,
        maxLength: 200
      })

      ctx.body = ctxBody({ success: true, code: 200, msg: '生成成功', data: result })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: 500, msg: err.message || '生成失败', data: null })
    }
  }
}

export { ResumeAiController }
export const resumeAiController = new ResumeAiController()