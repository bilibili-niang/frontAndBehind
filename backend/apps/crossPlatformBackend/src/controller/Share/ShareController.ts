/**
 * Share Controller - 分享核心 CRUD + 列表 + 详情 + 我的发布 + 搜刮 + 后台管理（分类）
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
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import { SHARE_STATUS } from '@/config/shareEnums'
import { detailOnlyLogger } from '@/config/log4j'

const normalizePage = (value: unknown, fallback: number, max?: number) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.min(Math.floor(parsed), max ?? Number.MAX_SAFE_INTEGER)
}

class ShareController {
  /** 列表（公开） */
  @routeConfig({
    method: 'get',
    path: '/share/list',
    summary: '分享列表（公开浏览，按分类/平台/关键词筛选，仅爬取来源）',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  async list(ctx: Context) {
    try {
      const q = ctx.query as any
      detailOnlyLogger.trace(`[ShareController.list] 请求参数: ${JSON.stringify(q)}`)
      const result = await shareService.list({
        current: normalizePage(q.current || q.page, 1),
        size: normalizePage(q.size, 20, 100),
        keyword: q.keyword,
        categoryId: q.categoryId,
        platform: q.platform,
        status: SHARE_STATUS.ONLINE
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
      // TMDB 惰性富化：fire-and-forget，不影响响应耗时；内部已吞异常记日志（PanCrawl void 先例）
      void tmdbMetaService.enrichShareLazy(data as any).catch(err => {
        detailOnlyLogger.error(`[ShareController.detail] TMDB 惰性富化异常: ${err?.message || err}`)
      })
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
      // viewCount +1（与 detail() 一致，原子 increment 避免并发丢计数）
      await ShareModel.increment('viewCount', { by: 1, where: { id: record.id } })
      const json = record.toJSON()
      // TMDB 惰性富化：C 端公开页同样触发（fire-and-forget）
      void tmdbMetaService.enrichShareLazy(json as any).catch(err => {
        detailOnlyLogger.error(`[ShareController.publicByHash] TMDB 惰性富化异常: ${err?.message || err}`)
      })
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '查询成功',
        data: {
          id: json.id,
          title: json.title,
          url: json.url,
          extractCode: json.extractCode,
          platform: json.platform,
          /** 链接健康状态：0=未检测 / 1=有效 / 2=失效（C 端渲染"已失效"角标）/ 3=检测异常 */
          linkStatus: json.linkStatus ?? 0,
          /** 最后一次复检时间（角标 tooltip 显示检测新鲜度） */
          linkCheckedAt: json.linkCheckedAt ?? null,
          viewCount: (json.viewCount || 0) + 1,
          /** TMDB 影视元数据（C 端海报墙/影片信息；首次访问可能为 null，下次请求带出） */
          tmdbMeta: json.tmdbMeta ?? null,
          createdAt: json.createdAt
        }
      })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: e?.message || '查询失败', data: null })
    }
  }

  /** 发布分享（自动识别平台） */
  // ========== 后台管理接口（share:manage） ==========

  @routeConfig({
    method: 'get',
    path: '/admin/share/list',
    summary: '后台分享管理列表（全量含已下架，仅爬取来源）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminList(ctx: Context) {
    try {
      const q = ctx.query as any
      detailOnlyLogger.trace(`[ShareController.adminList] 请求参数: ${JSON.stringify(q)}`)
      const result = await shareService.list({
        current: normalizePage(q.current, 1),
        size: normalizePage(q.size, 20, 100),
        keyword: q.keyword,
        categoryId: q.categoryId,
        platform: q.platform,
        status: q.status !== undefined ? Number(q.status) : undefined,
        linkStatus: q.linkStatus !== undefined ? Number(q.linkStatus) : undefined,
        sourceType: q.sourceType && q.sourceType !== 'all' ? q.sourceType : undefined
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取后台分享列表成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取后台分享列表失败', data: getErrorMessage(e) })
    }
  }

  /** 后台详情（不增加浏览量） */
  @routeConfig({
    method: 'get',
    path: '/admin/share/detail/:id',
    summary: '后台分享详情（不增加浏览量）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminDetail(ctx: Context) {
    try {
      const data = await shareService.adminDetail(ctx.params.id)
      // TMDB 惰性富化：后台详情同样触发（fire-and-forget）
      void tmdbMetaService.enrichShareLazy(data as any).catch(err => {
        detailOnlyLogger.error(`[ShareController.adminDetail] TMDB 惰性富化异常: ${err?.message || err}`)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取后台详情成功', data })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取后台详情失败', data: null })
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
      const res = await shareService.adminSetStatus(id, SHARE_STATUS.DELETED)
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
      const res = await shareService.adminSetStatus(id, SHARE_STATUS.ONLINE)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '恢复成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '恢复失败', data: null })
    }
  }

  // ========== 后台管理：TMDB 富化 ==========

  /** 后台单条立即富化（同步强制重查） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/tmdb-enrich/:id',
    summary: '后台单条 TMDB 立即富化（同步强制重查，返回富化后的 tmdbMeta）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminTmdbEnrichOne(ctx: Context) {
    try {
      const meta = await tmdbMetaService.enrichShareNow(ctx.params.id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '富化完成', data: meta })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '富化失败', data: null })
    }
  }

  /** 后台批量富化（扫 tmdbMeta 为空的记录；notFound 过期重试不在范围，见交接文档 §4 已知限制） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/tmdb-enrich',
    summary: '后台批量 TMDB 富化（默认 20 条，上限 100）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20)
  }).default({}))
  async adminTmdbEnrichBatch(ctx: Context) {
    try {
      const { limit } = (ctx.parsed?.body as any) ?? { limit: 20 }
      const report = await tmdbMetaService.batchEnrich(limit)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '批量富化完成', data: report })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '批量富化失败', data: null })
    }
  }

  // ========== 后台管理：TMDB 配置（cron_config 单一数据源，明文读写不脱敏） ==========

  /** 读取 TMDB 配置（明文） */
  @routeConfig({
    method: 'get',
    path: '/admin/share/tmdb-config',
    summary: '读取 TMDB 配置（明文不脱敏；accessToken 主凭据 / apiKey 备用 / fixedIp DNS 污染 workaround）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminTmdbConfigGet(ctx: Context) {
    try {
      const config = await tmdbMetaService.peekConfig()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取 TMDB 配置成功', data: config })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取 TMDB 配置失败', data: null })
    }
  }

  /** 写入 TMDB 配置（整体覆盖，写后清内存缓存即时生效） */
  @routeConfig({
    method: 'put',
    path: '/admin/share/tmdb-config',
    summary: '写入 TMDB 配置（整体覆盖）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(z.object({
    accessToken: z.string().nonempty(),
    apiKey: z.string().optional(),
    fixedIp: z.string().optional()
  }))
  async adminTmdbConfigUpdate(ctx: Context) {
    try {
      const config = (ctx.parsed?.body as any) ?? {}
      const saved = await tmdbMetaService.setConfig(config)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: 'TMDB 配置已保存', data: saved })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '保存 TMDB 配置失败', data: null })
    }
  }

  /** TMDB 连通性测试 */
  @routeConfig({
    method: 'post',
    path: '/admin/share/tmdb-config/test',
    summary: 'TMDB 连通性测试（用当前配置请求 /3/configuration）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminTmdbConfigTest(ctx: Context) {
    try {
      const result = await tmdbMetaService.testConfig()
      ctx.body = ctxBody({
        success: result.success,
        code: result.success ? ResponseCode.OK : ResponseCode.BAD_REQUEST,
        msg: result.message,
        data: result
      })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '测试失败', data: null })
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
        current: normalizePage(q.current, 1),
        size: normalizePage(q.size, 20, 100)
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
}

export { ShareController }