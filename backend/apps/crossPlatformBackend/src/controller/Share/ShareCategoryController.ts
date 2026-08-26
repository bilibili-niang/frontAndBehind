/**
 * ShareCategory Controller - 分享分类（仅公开读取）
 *
 * Story: 5.3-category-management
 * Tags: ['资源分享-分类']
 * 管理端 create/update/delete 已在 ShareController（/admin/share/category/*）
 */

import { responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { shareCategoryService } from '@/service/Share/ShareCategoryService'
import { getErrorMessage } from '@/types/controller'

class ShareCategoryController {
  @routeConfig({
    method: 'get',
    path: '/share/category/list',
    summary: '全部分类列表（公开）',
    tags: ['资源分享-分类']
  })
  @responses(commonResponse({ data: z.array(z.any()) }))
  async listAll(ctx: Context) {
    try {
      const data = await shareCategoryService.listAll()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取分类列表成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取分类列表失败', data: getErrorMessage(e) })
    }
  }
}

export { ShareCategoryController }