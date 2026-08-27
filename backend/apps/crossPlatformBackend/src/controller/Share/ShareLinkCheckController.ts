/**
 * Share 链接健康检测 Controller
 *
 * POST /share/link-check — 管理端手动触发网盘链接有效性检测
 * 检测结果写回 share.linkStatus / linkCheckedAt / linkCheckReason（不触碰运营状态 status）
 * 同步执行，单次上限 50 条；C 端根据 linkStatus 渲染"已失效"角标
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import { shareLinkCheckService } from '@/service/Share/ShareLinkCheckService'

/** 触发链接检测请求 Body */
export const TriggerLinkCheckReq = z.object({
  ids: z.array(z.string()).optional().describe('精确指定资源 ID 列表（优先于 scope，用于单条复检）'),
  scope: z.enum(['pending', 'all']).optional().describe('检测范围：pending=未检测+检测异常重试（默认），all=全量复检'),
  limit: z.coerce.number().int().min(1).max(50).optional().describe('单次检测上限，默认 20，最大 50（同步接口防超时）')
})

/** 单条检测结果 */
const LinkCheckItem = z.object({
  id: z.string().describe('资源 ID'),
  title: z.string().describe('资源标题'),
  platform: z.string().describe('网盘平台'),
  url: z.string().describe('分享链接'),
  linkStatus: z.number().int().describe('0=未检测 / 1=有效 / 2=失效 / 3=检测异常'),
  reason: z.string().describe('判定依据'),
  shareTitle: z.string().nullable().describe('检测时抓到的分享标题（实际内容证据）'),
  elapsedMs: z.number().int().describe('单条检测耗时(ms)')
})

class ShareLinkCheckController {
  @routeConfig({
    method: 'post',
    path: '/share/link-check',
    summary: '手动触发网盘链接有效性检测',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(TriggerLinkCheckReq)
  @responses(commonResponse({
    data: z.object({
      total: z.number().int().describe('本次检测条数'),
      valid: z.number().int().describe('有效数'),
      invalid: z.number().int().describe('失效数'),
      error: z.number().int().describe('检测异常数'),
      items: z.array(LinkCheckItem).describe('逐条检测结果')
    })
  }))
  async trigger(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      const summary = await shareLinkCheckService.trigger({
        ids: data.ids,
        scope: data.scope,
        limit: data.limit
      })
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: `检测完成：有效 ${summary.valid} / 失效 ${summary.invalid} / 异常 ${summary.error}，共 ${summary.total} 条`,
        data: summary
      })
    } catch (e: unknown) {
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: getErrorMessage(e) || '链接检测失败',
        data: null
      })
    }
  }
}

export { ShareLinkCheckController }
