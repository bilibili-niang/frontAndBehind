/**
 * ResumeTemplate Controller
 *
 * Story: ENG-101
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.1
 */

import { Context } from 'koa'
import { body, middlewares, ParsedArgs, responses, routeConfig } from 'koa-swagger-decorator'
import { ctxBody } from '@behind/utils'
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
      ctx.body = ctxBody({ success: true, code: 200, msg: '查询成功', data: result })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: 500, msg: err.message || '查询失败', data: null })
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
        ctx.body = ctxBody({ success: false, code: 400, msg: '缺少模板ID', data: null })
        return
      }
      const tpl = await resumeTemplateService.detail(id.toString())
      ctx.body = ctxBody({ success: true, code: 200, msg: '查询成功', data: tpl })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: 404, msg: err.message || '模板不存在', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/resume-template/create',
    summary: '创建简历模板',
    tags: ['简历', '模板'],
    request: { headers: headerParams() }
  })
  @body('application/json', {
    type: 'object',
    required: ['name'],
    properties: {
      name: { type: 'string', maxLength: 50 },
      layout: { type: 'object' },
      thumbnail: { type: 'string', maxLength: 500 },
      description: { type: 'string', maxLength: 200 }
    }
  })
  @middlewares([jwtMust, permissionMust('resumeTemplate:create')])
  async create(ctx: Context, args: ParsedArgs<{ body: any }>) {
    try {
      const userId = getCurrentUserId(ctx)
      if (!userId) {
        ctx.body = ctxBody({ success: false, code: 401, msg: '未登录', data: null })
        return
      }
      const tpl = await resumeTemplateService.create(userId, args.body)
      ctx.body = ctxBody({ success: true, code: 200, msg: '创建成功', data: tpl })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('已存在') ? 409 : 500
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
  @body('application/json', {
    type: 'object',
    properties: {
      name: { type: 'string', maxLength: 50 },
      layout: { type: 'object' },
      thumbnail: { type: 'string', maxLength: 500 },
      description: { type: 'string', maxLength: 200 },
      isActive: { type: 'integer', enum: [0, 1] }
    }
  })
  @middlewares([jwtMust, permissionMust('resumeTemplate:update')])
  async update(ctx: Context, args: ParsedArgs<{ body: any }>) {
    try {
      const id = ctx.params.id
      if (!id) {
        ctx.body = ctxBody({ success: false, code: 400, msg: '缺少模板ID', data: null })
        return
      }
      const tpl = await resumeTemplateService.update(id.toString(), args.body)
      ctx.body = ctxBody({ success: true, code: 200, msg: '更新成功', data: tpl })
    } catch (e: unknown) {
      const err = e as { message?: string }
      const status = err.message?.includes('已存在') ? 409 : err.message?.includes('不存在') ? 404 : 500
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
        ctx.body = ctxBody({ success: false, code: 400, msg: '缺少模板ID', data: null })
        return
      }
      await resumeTemplateService.remove(id.toString())
      ctx.body = ctxBody({ success: true, code: 200, msg: '删除成功', data: null })
    } catch (e: unknown) {
      const err = e as { message?: string }
      ctx.body = ctxBody({ success: false, code: 404, msg: err.message || '删除失败', data: null })
    }
  }
}

export { ResumeTemplateController }
export const resumeTemplateController = new ResumeTemplateController()