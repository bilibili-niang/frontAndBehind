/**
 * Share Controller - 分享核心 CRUD + 列表 + 详情 + 我的发布 + 搜刮 + 后台管理（分类 / 标签 / 评论 / 举报）
 *
 * Story: 1.5-controller-and-router + 2.1-2.5 + 5.x
 * Tags: ['资源分享']
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { shareService } from '@/service/Share/ShareService'
import { shareCategoryService } from '@/service/Share/ShareCategoryService'
import { shareTagService } from '@/service/Share/ShareTagService'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { shareCreateRateLimit } from '@/middleware/rateLimit/shareCreateRateLimit'
import { getErrorMessage } from '@/types/controller'
import { SHARE_STATUS } from '@/config/shareEnums'
import { info as logInfo } from '@/config/log4j'

class ShareController {
  /** 列表（公开） */
  @routeConfig({
    method: 'get',
    path: '/share/list',
    summary: '分享列表（公开浏览，按状态/分类/平台/关键词/来源类型筛选）',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  async list(ctx: Context) {
    try {
      const q = ctx.query as any
      logInfo(`[ShareController.list] 请求参数: ${JSON.stringify(q)}`)
      const result = await shareService.list({
        current: Number(q.current || q.page || 1),
        size: Number(q.size || 20),
        keyword: q.keyword,
        categoryId: q.categoryId,
        platform: q.platform,
        status: q.status ? Number(q.status) : SHARE_STATUS.ONLINE,
        sourceType: q.sourceType || 'all'
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取分享列表成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取分享列表失败', data: getErrorMessage(e) })
    }
  }

  /** 详情（公开） */
  @routeConfig({
    method: 'get',
    path: '/share/detail/:id',
    summary: '分享详情（公开，viewCount +1）',
    tags: ['资源分享']
  })
  async detail(ctx: Context) {
    try {
      const id = ctx.params.id
      const data = await shareService.detail(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取详情成功', data })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取详情失败', data: null })
    }
  }

  /** 公开访问 — 按 urlHash 查询（无鉴权） */
  @routeConfig({
    method: 'get',
    path: '/share/public/by-hash/:urlHash',
    summary: '公开访问 — 通过 urlHash 查询分享（无鉴权）',
    tags: ['资源分享', '公开']
  })
  async publicByHash(ctx: Context) {
    try {
      const urlHash = ctx.params.urlHash
      if (!urlHash || !/^[a-f0-9]{64}$/.test(urlHash)) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: 'urlHash 不合法', data: null })
        return
      }
      const ShareModel = (await import('@/config/db')).default.models.Share as any
      const record = await ShareModel.findOne({
        where: { urlHash, status: 0 }
      })
      if (!record) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.NOT_FOUND, msg: '分享不存在或已下架', data: null })
        return
      }
      // viewCount +1（与 detail() 一致）
      await ShareModel.update(
        { viewCount: (record.viewCount || 0) + 1 },
        { where: { id: record.id } }
      )
      const json = record.toJSON()
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '查询成功',
        data: {
          id: json.id,
          title: json.title,
          description: json.description,
          url: json.url,
          extractCode: json.extractCode,
          coverImage: json.coverImage,
          platform: json.platform,
          viewCount: (json.viewCount || 0) + 1,
          createdAt: json.createdAt
        }
      })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: e?.message || '查询失败', data: null })
    }
  }

  /** 发布分享（自动识别平台） */
  @routeConfig({
    method: 'post',
    path: '/share/create',
    summary: '发布分享（自动识别平台）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, shareCreateRateLimit(), permissionMust('share:create')])
  @body(z.object({
    title: z.string().nonempty(),
    url: z.string().nonempty(),
    categoryId: z.coerce.string().nonempty(),
    description: z.string().optional(),
    coverImage: z.string().optional(),
    extractCode: z.string().optional(),
    scrapedData: z.any().optional()
  }))
  async create(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const data = ctx.parsed?.body as any
      const res = await shareService.create(userId, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '发布成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '发布失败', data: null })
    }
  }

  /** 编辑（本人） */
  @routeConfig({
    method: 'put',
    path: '/share/update/:id',
    summary: '编辑分享（仅本人）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust])
  async update(ctx: Context) {
    try {
      const id = ctx.params.id
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const data = ctx.request.body as any
      const res = await shareService.update(id, userId, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '更新成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '更新失败', data: null })
    }
  }

  /** 下架（本人） */
  @routeConfig({
    method: 'delete',
    path: '/share/remove/:id',
    summary: '下架分享（仅本人）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust])
  async remove(ctx: Context) {
    try {
      const id = ctx.params.id
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const res = await shareService.remove(id, userId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '下架成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '下架失败', data: null })
    }
  }

  /** 重新上架（本人） */
  @routeConfig({
    method: 'post',
    path: '/share/restore/:id',
    summary: '重新上架分享（仅本人）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust])
  async restore(ctx: Context) {
    try {
      const id = ctx.params.id
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const res = await shareService.restore(id, userId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '重新上架成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '上架失败', data: null })
    }
  }

  /** 我的发布 */
  @routeConfig({
    method: 'get',
    path: '/share/my-publish',
    summary: '我的发布列表（需登录）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust])
  async myPublish(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const q = ctx.query as any
      const result = await shareService.myPublish(userId, {
        current: Number(q.current || 1),
        size: Number(q.size || 20),
        descs: 'createdAt'
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取我的发布成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取我的发布失败', data: getErrorMessage(e) })
    }
  }

  // ========== 后台管理接口（share:manage） ==========

  @routeConfig({
    method: 'get',
    path: '/admin/share/list',
    summary: '后台分享管理列表（全量含已下架，支持来源类型筛选）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminList(ctx: Context) {
    try {
      const q = ctx.query as any
      logInfo(`[ShareController.adminList] 请求参数: ${JSON.stringify(q)}`)
      const result = await shareService.list({
        current: Number(q.current || 1),
        size: Number(q.size || 20),
        keyword: q.keyword,
        categoryId: q.categoryId,
        platform: q.platform,
        status: q.status !== undefined ? Number(q.status) : undefined,
        sourceType: q.sourceType || 'all'
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取后台分享列表成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取后台分享列表失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/admin/share/remove/:id',
    summary: '后台强制下架/删除',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminRemove(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareService.update(id, (ctx as any).user?.id || '', { status: 2 } as any)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '强制删除成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '删除失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/admin/share/restore/:id',
    summary: '后台恢复分享',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminRestore(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareService.update(id, (ctx as any).user?.id || '', { status: 0 } as any)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '恢复成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '恢复失败', data: null })
    }
  }

  // ========== 后台管理：分类 ==========

  @routeConfig({
    method: 'get',
    path: '/admin/share/category/list',
    summary: '后台分类列表（分页）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminCategoryList(ctx: Context) {
    try {
      const q = ctx.query as any
      const result = await shareCategoryService.listPaged({
        current: Number(q.current || 1),
        size: Number(q.size || 20)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取分类列表成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取分类列表失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/admin/share/category/create',
    summary: '后台创建分类',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(z.object({
    name: z.string().nonempty(),
    slug: z.string().nonempty(),
    icon: z.string().nonempty(),
    order: z.coerce.number().default(0),
    description: z.string().optional()
  }))
  async adminCategoryCreate(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      const res = await shareCategoryService.create(data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '创建分类成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '创建分类失败', data: null })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/admin/share/category/update/:id',
    summary: '后台更新分类',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminCategoryUpdate(ctx: Context) {
    try {
      const id = ctx.params.id
      const data = ctx.request.body as any
      const res = await shareCategoryService.update(id, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '更新分类成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '更新分类失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/admin/share/category/delete/:id',
    summary: '后台删除分类',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminCategoryDelete(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareCategoryService.delete(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除分类成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '删除分类失败', data: null })
    }
  }

  // ========== 后台管理：标签 ==========

  @routeConfig({
    method: 'get',
    path: '/admin/share/tag/list',
    summary: '后台标签列表（分页）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminTagList(ctx: Context) {
    try {
      const q = ctx.query as any
      const result = await shareTagService.listPaged({
        current: Number(q.current || 1),
        size: Number(q.size || 20)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取标签列表成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取标签列表失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/admin/share/tag/create',
    summary: '后台创建标签',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(z.object({
    name: z.string().nonempty(),
    slug: z.string().nonempty()
  }))
  async adminTagCreate(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      const res = await shareTagService.create(data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '创建标签成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '创建标签失败', data: null })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/admin/share/tag/update/:id',
    summary: '后台更新标签',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminTagUpdate(ctx: Context) {
    try {
      const id = ctx.params.id
      const data = ctx.request.body as any
      const res = await shareTagService.update(id, data)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '更新标签成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '更新标签失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/admin/share/tag/delete/:id',
    summary: '后台删除标签',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminTagDelete(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareTagService.delete(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除标签成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '删除标签失败', data: null })
    }
  }

  // ========== 批量导入（PanCrawlResource → Share） ==========

  @routeConfig({
    method: 'post',
    path: '/share/batch-import',
    summary: '批量导入爬取资源到分享表',
    tags: ['资源分享']
  })
  @middlewares([jwtMust])
  @body(z.object({
    resources: z.array(z.object({
      title: z.string().nonempty(),
      url: z.string().nonempty(),
      categoryId: z.string().nonempty(),
      description: z.string().optional(),
      extractCode: z.string().optional(),
      taskId: z.string().optional(),
      searchQuery: z.string().optional()
    })).nonempty()
  }))
  async batchImport(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const data = ctx.parsed?.body as any
      logInfo(`[ShareController.batchImport] 用户 ${userId} 请求批量导入 ${data.resources.length} 条资源`)
      const result = await shareService.batchImport(userId, data.resources)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '批量导入完成', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '批量导入失败', data: null })
    }
  }
}

export { ShareController }