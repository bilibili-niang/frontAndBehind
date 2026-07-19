/**
 * ShareTag Controller - 分享标签 CRUD
 *
 * Story: 5.4-tag-management
 * Tags: ['资源分享-标签']
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody } from '@behind/utils'
import { shareTagService } from '@/service/Share/ShareTagService'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'

class ShareTagController {
  @routeConfig({
    method: 'get',
    path: '/share/tag/list',
    summary: '全部标签列表',
    tags: ['资源分享-标签']
  })
  async listAll(ctx: Context) {
    try {
      const data = await shareTagService.listAll()
      ctx.body = ctxBody({ success: true, code: 200, msg: '获取标签列表成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: 500, msg: '获取标签列表失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/share/tag/create',
    summary: '创建标签',
    tags: ['资源分享-标签']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(z.object({
    name: z.string().nonempty(),
    slug: z.string().nonempty()
  }))
  async create(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      const res = await shareTagService.create(data)
      ctx.body = ctxBody({ success: true, code: 200, msg: '创建标签成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || 500, msg: e?.message || '创建标签失败', data: null })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/share/tag/update/:id',
    summary: '更新标签',
    tags: ['资源分享-标签']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async update(ctx: Context) {
    try {
      const id = ctx.params.id
      const data = ctx.request.body as any
      const res = await shareTagService.update(id, data)
      ctx.body = ctxBody({ success: true, code: 200, msg: '更新标签成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || 500, msg: e?.message || '更新标签失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/share/tag/delete/:id',
    summary: '删除标签',
    tags: ['资源分享-标签']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async delete(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareTagService.delete(id)
      ctx.body = ctxBody({ success: true, code: 200, msg: '删除标签成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || 500, msg: e?.message || '删除标签失败', data: null })
    }
  }
}

export { ShareTagController }