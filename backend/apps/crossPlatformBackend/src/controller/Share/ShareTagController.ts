/**
 * ShareTag Controller - 分享标签（仅公开读取）
 *
 * Story: 5.4-tag-management
 * Tags: ['资源分享-标签']
 * 管理端 create/update/delete 已在 ShareController（/admin/share/tag/*）
 */

import { responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { shareTagService } from '@/service/Share/ShareTagService'
import { getErrorMessage } from '@/types/controller'

class ShareTagController {
  @routeConfig({
    method: 'get',
    path: '/share/tag/list',
    summary: '全部标签列表（公开）',
    tags: ['资源分享-标签']
  })
  async listAll(ctx: Context) {
    try {
      const data = await shareTagService.listAll()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取标签列表成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取标签列表失败', data: getErrorMessage(e) })
    }
  }
}

export { ShareTagController }