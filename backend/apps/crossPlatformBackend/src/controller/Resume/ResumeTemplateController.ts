/**
 * ResumeTemplate Controller
 *
 * Story: ENG-101
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.1
 */

import { Context } from 'koa'
import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { ctxBody, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { headerParams, paginationQuery } from '@/controller/common'
import { resumeTemplateService } from '@/service/ResumeTemplateService'
import { getCurrentUserId } from '@/utils'

class ResumeTemplateController {
  @routeConfig({
    method: 'get',
    path: '/resume-template/list',
    summary: '简历模板列表',
    tags: ['简历', '模板'],
    request: { headers: headerParams(), query: paginationQuery() }
  })
  @middlewares([jwtMust])
  async list(ctx: Context) {
    try {
      const q = (ctx as any).parsed?.query || {}
      const result = await resumeTemplateService.list({
        current: Number(q.current || q.page || 1),
        size: Number(q.size || 20),
        includeDisabled: q.includeDisabled === 'true' || q.includeDisabled === true
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '查询成功', data: result })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: err.message || '查询失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/resume-template/detail/:id',
    summary: '简历模板详情',
    tags: ['简历', '模板'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust])
  async detail(ctx: Context) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '缺少模板ID', data: null })
        return
      }
      const tpl = await resumeTemplateService.detail(id.toString())
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '查询成功', data: tpl })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: ResponseCode.NOT_FOUND, msg: err.message || '模板不存在', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/resume-template/create',
    summary: '创建简历模板',
    tags: ['简历', '模板'],
    request: { headers: headerParams() }
  })
  @body(z.object({
    name: z.string().max(50),
    layout: z.any().optional(),
    thumbnail: z.string().max(500).optional(),
    description: z.string().max(200).optional()
  }))
  @middlewares([jwtMust, permissionMust('resumeTemplate:create')])
  async create(ctx: Context) {
    try {
      const userId = getCurrentUserId(ctx)
      if (!userId) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.UNAUTHORIZED, msg: '未登录', data: null })
        return
      }
      const data = (ctx as any).parsed?.body || ctx.request.body
      const tpl = await resumeTemplateService.create(userId, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '创建成功', data: tpl })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('已存在') ? ResponseCode.CONFLICT : ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: status, msg: err.message || '创建失败', data: null })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/resume-template/update/:id',
    summary: '更新简历模板',
    tags: ['简历', '模板'],
    request: { headers: headerParams() }
  })
  @body(z.object({
    name: z.string().max(50).optional(),
    layout: z.any().optional(),
    thumbnail: z.string().max(500).optional(),
    description: z.string().max(200).optional(),
    isActive: z.number().int().optional()
  }))
  @middlewares([jwtMust, permissionMust('resumeTemplate:update')])
  async update(ctx: Context) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '缺少模板ID', data: null })
        return
      }
      const data = (ctx as any).parsed?.body || ctx.request.body
      const tpl = await resumeTemplateService.update(id.toString(), data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '更新成功', data: tpl })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('已存在') ? ResponseCode.CONFLICT : err.message?.includes('不存在') ? ResponseCode.NOT_FOUND : ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: status, msg: err.message || '更新失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/resume-template/delete/:id',
    summary: '删除简历模板（软删）',
    tags: ['简历', '模板'],
    request: { headers: headerParams() }
  })
  @middlewares([jwtMust, permissionMust('resumeTemplate:delete')])
  async remove(ctx: Context) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '缺少模板ID', data: null })
        return
      }
      await resumeTemplateService.remove(id.toString())
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除成功', data: null })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: ResponseCode.NOT_FOUND, msg: err.message || '删除失败', data: null })
    }
  }
}

export { ResumeTemplateController }
export const resumeTemplateController = new ResumeTemplateController()
