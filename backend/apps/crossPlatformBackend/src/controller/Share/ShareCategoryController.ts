/**
 * ShareCategory Controller - 分享分类 CRUD（C 端公开 + 后台管理）
 *
 * Story: 5.3-category-management
 * Tags: ['资源分享-分类']
 */

import { body, query, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody } from '@behind/utils'
import { shareCategoryService } from '@/service/Share/ShareCategoryService'
import { jwtMust, permissionMust } from '@/middleware'
import { permissionMust as _perm } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'

class ShareCategoryController {
  /** 全部分类（C 端公开） */
  @routeConfig({
    method: 'get',
    path: '/share/category/list',
    summary: '全部分类列表',
    tags: ['资源分享-分类']
  })
  async listAll(ctx: Context) {
    try {
      const data = await shareCategoryService.listAll()
      ctx.body = ctxBody({ success: true, code: 200, msg: '获取分类列表成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: 500, msg: '获取分类列表失败', data: getErrorMessage(e) })
    }
  }

  /** 创建（admin） */
  @routeConfig({
    method: 'post',
    path: '/share/category/create',
    summary: '创建分类',
    tags: ['资源分享-分类']
  })
  @middlewares([jwtMust, _perm('share:manage')])
  @body(z.object({
    name: z.string().nonempty(),
    slug: z.string().nonempty(),
    icon: z.string().nonempty(),
    order: z.coerce.number().default(0),
    description: z.string().optional()
  }))
  async create(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      const res = await shareCategoryService.create(data)
      ctx.body = ctxBody({ success: true, code: 200, msg: '创建分类成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || 500, msg: e?.message || '创建分类失败', data: null })
    }
  }

  /** 更新（admin） */
  @routeConfig({
    method: 'put',
    path: '/share/category/update/:id',
    summary: '更新分类',
    tags: ['资源分享-分类']
  })
  @middlewares([jwtMust, _perm('share:manage')])
  async update(ctx: Context) {
    try {
      const id = ctx.params.id
      const data = ctx.request.body as any
      const res = await shareCategoryService.update(id, data)
      ctx.body = ctxBody({ success: true, code: 200, msg: '更新分类成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || 500, msg: e?.message || '更新分类失败', data: null })
    }
  }

  /** 删除（admin，软删） */
  @routeConfig({
    method: 'delete',
    path: '/share/category/delete/:id',
    summary: '删除分类',
    tags: ['资源分享-分类']
  })
  @middlewares([jwtMust, _perm('share:manage')])
  async delete(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareCategoryService.delete(id)
      ctx.body = ctxBody({ success: true, code: 200, msg: '删除分类成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || 500, msg: e?.message || '删除分类失败', data: null })
    }
  }
}

export { ShareCategoryController }