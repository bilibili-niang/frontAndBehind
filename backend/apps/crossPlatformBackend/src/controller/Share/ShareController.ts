/**
 * Share Controller - 分享核心 CRUD + 列表 + 详情 + 我的发布 + 搜刮 + 后台管理
 *
 * Story: 1.5-controller-and-router + 2.1-2.5 + 5.x
 * Tags: ['资源分享']
 */

import https from 'node:https'
import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { shareService } from '@/service/Share/ShareService'
import { filmService } from '@/service/Share/FilmService'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'
import { metaMatchService } from '@/service/Share/MetaMatchService'
import { isMetaSource } from '@/service/Share/MetaProvider'
import { jwtMust } from '@/middleware'
import { roleMust } from '@/middleware/permission'
import { getErrorCode, getErrorMessage } from '@/types/controller'
import type { KoaContextWithUser } from '@/types'
import { normalizePositiveInt } from '@behind/common'
import { SHARE_STATUS } from '@/config/shareEnums'
import { detailOnlyLogger } from '@/config/log4j'
import { aiReviewService } from '@/service/Share/AiReviewService'

class ShareController {
  /** 列表（公开） */
  @routeConfig({
    method: 'get',
    path: '/share/list',
    summary: '分享列表（公开浏览，仅爬取来源；仅返回有文件树的资源，支持 sort 排序）',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  async list(ctx: Context) {
    try {
      const q = ctx.query as any
      detailOnlyLogger.trace(`[ShareController.list] 请求参数: ${JSON.stringify(q)}`)
      const result = await shareService.list({
        current: normalizePositiveInt(q.current || q.page, 1),
        size: normalizePositiveInt(q.size, 20, 100),
        keyword: q.keyword,
        platform: q.platform,
        status: SHARE_STATUS.ONLINE,
        // FR-1 首页文件树门槛：公开列表仅出有树资源（管理端 adminList 不传，看全量）
        publicScope: true,
        // FR-4 排序：白名单在 service 层，非法值回落默认
        sort: q.sort,
        // 标签 AND 筛选：逗号分隔的标签 ID（资源需同时拥有全部标签）
        tagIds: q.tagIds ? String(q.tagIds).split(',').filter(Boolean) : undefined,
        // R5 TMDB 元数据筛选：genre 白名单校验在 service 层，年份 Number 强转
        genre: q.genre,
        yearFrom: q.yearFrom !== undefined ? Number(q.yearFrom) : undefined,
        yearTo: q.yearTo !== undefined ? Number(q.yearTo) : undefined
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取分享列表成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取分享列表失败', data: getErrorMessage(e) })
    }
  }

  /** 落地页聚合数据（公开）：背书统计+平台条一次拿齐，服务端 5 分钟缓存，毫秒级响应 */
  @routeConfig({
    method: 'get',
    path: '/share/landing-summary',
    summary: '落地页聚合数据（公开）：统计数字 + 平台条，进程内缓存 5 分钟',
    tags: ['资源分享']
  })
  @responses(commonResponse({
    data: z.object({
      stats: z.object({ totalShares: z.number(), movieCount: z.number() }),
      platforms: z.array(z.object({ platform: z.string(), count: z.number() }))
    })
  }))
  async landingSummary(ctx: Context) {
    try {
      const result = await shareService.landingSummary()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取落地页数据成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取落地页数据失败', data: getErrorMessage(e) })
    }
  }

  /** 统计（公开）：C 端落地页信任背书数字 */
  @routeConfig({
    method: 'get',
    path: '/share/stats',
    summary: '资源统计（公开）：上架总数 / 覆盖平台数 / 影视条目匹配数',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ totalShares: z.number(), platformCount: z.number(), movieCount: z.number() }) }))
  async stats(ctx: Context) {
    try {
      const result = await shareService.stats()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取资源统计成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取资源统计失败', data: getErrorMessage(e) })
    }
  }

  /** 平台筛选选项（公开）：库内实际有资源的平台 + 数量，动态生成筛选下拉 */
  @routeConfig({
    method: 'get',
    path: '/share/platforms',
    summary: '平台筛选选项（公开）：库内实际有资源的平台及数量',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.array(z.object({ platform: z.string(), count: z.number() })) }))
  async platforms(ctx: Context) {
    try {
      const result = await shareService.listPlatforms()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取平台列表成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取平台列表失败', data: getErrorMessage(e) })
    }
  }

  /** R6 搜索建议（公开）：输入防抖调用，仅回标题/海报/年份 */
  @routeConfig({
    method: 'get',
    path: '/share/suggest',
    summary: '搜索建议（公开）：按标题前 10 条去重建议',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.array(z.any()) }))
  async suggest(ctx: Context) {
    try {
      const data = await shareService.suggest(String((ctx.query as any).kw || ''))
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取搜索建议成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取搜索建议失败', data: getErrorMessage(e) })
    }
  }

  /** R3 作品聚合列表（公开）：按 tmdbId 分组，每组代表行 + 版本数 */
  @routeConfig({
    method: 'get',
    path: '/share/works',
    summary: '作品聚合列表（公开）：同 tmdbId 资源聚合为作品，代表行=活链>有树>高浏览',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  async works(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await shareService.listWorks({
        current: normalizePositiveInt(q.current || q.page, 1),
        size: normalizePositiveInt(q.size, 20, 50),
        keyword: q.keyword,
        sort: q.sort,
        platform: q.platform,
        genre: q.genre,
        yearFrom: q.yearFrom !== undefined && q.yearFrom !== '' ? Number(q.yearFrom) : undefined,
        yearTo: q.yearTo !== undefined && q.yearTo !== '' ? Number(q.yearTo) : undefined,
        tagIds: q.tagIds ? String(q.tagIds).split(',').filter(Boolean) : undefined
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取作品列表成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取作品列表失败', data: getErrorMessage(e) })
    }
  }

  /** R3 作品版本列表（公开）：同一作品全部资源版本 */
  @routeConfig({
    method: 'get',
    path: '/share/works/:tmdbId',
    summary: '作品版本列表（公开）：活链优先，含平台/码状态/健康状态',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.any() }))
  async workVersions(ctx: Context) {
    try {
      const data = await shareService.workVersions(ctx.params.tmdbId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取作品版本成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取作品版本失败', data: getErrorMessage(e) })
    }
  }

  // ==================== item 化读路径（.docs/09-22/资源item化模型重构需求实现文档.md 步骤5）====================

  /** R3-item 首页聚合列表（公开）：share_item 按外部 ID+季分组，剧集按季出卡 */
  @routeConfig({
    method: 'get',
    path: '/share/items',
    summary: 'item 聚合列表（公开）：同外部 ID+季的资源聚合为条目卡，剧集按季出卡',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  async items(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await shareService.listItems({
        current: normalizePositiveInt(q.current || q.page, 1),
        size: normalizePositiveInt(q.size, 20, 50),
        keyword: q.keyword,
        sort: q.sort,
        platform: q.platform,
        genre: q.genre,
        yearFrom: q.yearFrom !== undefined && q.yearFrom !== '' ? Number(q.yearFrom) : undefined,
        yearTo: q.yearTo !== undefined && q.yearTo !== '' ? Number(q.yearTo) : undefined,
        tagIds: q.tagIds ? String(q.tagIds).split(',').filter(Boolean) : undefined
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取条目列表成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取条目列表失败', data: getErrorMessage(e) })
    }
  }

  /** R3-item 组版本列表（公开）：同一条目的全部资源版本 */
  @routeConfig({
    method: 'get',
    path: '/share/items/versions/:groupKey',
    summary: '条目版本列表（公开）：同一条目全部资源版本，活链优先',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.any() }))
  async itemVersions(ctx: Context) {
    try {
      const data = await shareService.itemVersions(decodeURIComponent(ctx.params.groupKey))
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取条目版本成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取条目版本失败', data: getErrorMessage(e) })
    }
  }

  // ==================== 三级模型系列接口（P2，.docs/09-16/资源影片作品三级模型需求.md §6）====================

  /** 系列列表（公开）：作品卡分页，keyword 按名称过滤 */
  @routeConfig({
    method: 'get',
    path: '/share/series/list',
    summary: '系列（作品）列表（公开）：影片数/版本数汇总',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  async seriesList(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await filmService.listSeries({
        current: normalizePositiveInt(q.current || q.page, 1),
        size: normalizePositiveInt(q.size, 20, 50),
        keyword: q.keyword ? String(q.keyword) : undefined
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取系列列表成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取系列列表失败', data: getErrorMessage(e) })
    }
  }

  /** 系列详情（公开）：影片清单（同 tmdbId 季折叠）+ 每部版本数 */
  @routeConfig({
    method: 'get',
    path: '/share/series/:seriesId',
    summary: '系列详情（公开）：影片清单按年份排序',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.any() }))
  async seriesDetail(ctx: Context) {
    try {
      const data = await filmService.getSeriesDetail(ctx.params.seriesId)
      if (!data) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.NOT_FOUND, msg: '系列不存在', data: null })
        return
      }
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取系列详情成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取系列详情失败', data: getErrorMessage(e) })
    }
  }

  /** 影片归属系列（公开）：影片页「属于作品」入口 */
  @routeConfig({
    method: 'get',
    path: '/share/series/by-film/:tmdbId',
    summary: '影片归属系列（公开）：tmdbId → 系列卡片信息',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.any() }))
  async seriesByFilm(ctx: Context) {
    try {
      const id = Math.floor(Number(ctx.params.tmdbId))
      if (!Number.isFinite(id) || id <= 0) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: 'tmdbId 非法', data: null })
        return
      }
      const data = await filmService.getSeriesByFilm(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: data ? '获取归属系列成功' : '该影片未归组', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取归属系列失败', data: getErrorMessage(e) })
    }
  }

  /** R7 榜单（公开）：hot 热度榜 / weekly 近一周上新 */
  @routeConfig({
    method: 'get',
    path: '/share/rank',
    summary: '资源榜单（公开）：type=hot 热度榜（默认）/ weekly 近 7 天上新',
    tags: ['资源分享']
  })
  @responses(commonResponse({ data: z.array(z.any()) }))
  async rank(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await shareService.rank(q.type === 'weekly' ? 'weekly' : 'hot', Number(q.limit) || 20)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取榜单成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取榜单失败', data: getErrorMessage(e) })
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
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取详情失败', data: null })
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
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: e?.message || '查询失败', data: null })
    }
  }

  /** 发布分享（自动识别平台） */
  // ========== 后台管理接口（share:manage） ==========

  @routeConfig({
    method: 'get',
    path: '/admin/share/list',
    summary: '后台分享管理列表（含已下架与软删行，软删行带 deletedAt 可还原）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminList(ctx: Context) {
    try {
      const q = ctx.query as any
      detailOnlyLogger.trace(`[ShareController.adminList] 请求参数: ${JSON.stringify(q)}`)
      const result = await shareService.list({
        current: normalizePositiveInt(q.current, 1),
        // 管理端放开到 1000（配合列表页 pageSizeOptions；C 端 /share/list 维持 100 防拖库）
        size: normalizePositiveInt(q.size, 20, 1000),
        keyword: q.keyword,
        platform: q.platform,
        status: q.status !== undefined ? Number(q.status) : undefined,
        linkStatus: q.linkStatus !== undefined ? Number(q.linkStatus) : undefined,
        sourceType: q.sourceType && q.sourceType !== 'all' ? q.sourceType : undefined,
        tagIds: q.tagIds ? String(q.tagIds).split(',').filter(Boolean) : undefined,
        // 0922 T6.3：AI 识别状态筛选（白名单在 service 层）
        aiReviewStatus: q.aiReviewStatus || undefined,
        // 表头方向排序 / 提取码派生态过滤（白名单在 service 层，未知键静默回退默认排序）
        ascs: q.ascs || undefined,
        descs: q.descs || undefined,
        codeStatus: q.codeStatus || undefined,
        // 0929 进阶：删除状态筛选（query 里是 'true'/'false' 字符串，翻成 boolean；语义在 buildShareListWhere）
        deleted: q.deleted === 'true' ? true : q.deleted === 'false' ? false : undefined,
        // 0929 用户拍板：管理列表可见软删行（状态列「已删除」徽章 + 还原操作）
        withDeleted: true
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取后台分享列表成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: '获取后台分享列表失败', data: getErrorMessage(e) })
    }
  }

  /** 后台详情（不增加浏览量） */
  @routeConfig({
    method: 'get',
    path: '/admin/share/detail/:id',
    summary: '后台分享详情（不增加浏览量）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminDetail(ctx: Context) {
    try {
      const data = await shareService.adminDetail(ctx.params.id)
      // TMDB 惰性富化：后台详情同样触发（fire-and-forget）
      void tmdbMetaService.enrichShareLazy(data as any).catch(err => {
        detailOnlyLogger.error(`[ShareController.adminDetail] TMDB 惰性富化异常: ${err?.message || err}`)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取后台详情成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取后台详情失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/admin/share/remove/:id',
    summary: '后台删除（paranoid 软删写 deletedAt）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminRemove(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareService.adminRemove(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除成功', data: res })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '删除失败', data: null })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/admin/share/restore/:id',
    summary: '后台恢复分享（软删行清 deletedAt 复位上架）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminRestore(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareService.adminRestore(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '恢复成功', data: res })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '恢复失败', data: null })
    }
  }

  /** 后台批量上架/下架（管理端多选操作；破坏性的删除仅开放单条，不在批量范围） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/batch-status',
    summary: '后台批量上架/下架（单次上限 100；仅支持 上架(0)/下架(1)）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    ids: z.array(z.string()).min(1).max(100),
    status: z
      .number()
      .int()
      .refine(v => v === SHARE_STATUS.ONLINE || v === SHARE_STATUS.OFFLINE, '批量操作仅支持上架/下架')
  }))
  async adminBatchSetStatus(ctx: Context) {
    try {
      const { ids, status } = ctx.parsed?.body as any
      const res = await shareService.adminBatchSetStatus(ids, status)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: `已更新 ${res.affected} 条`, data: res })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '批量操作失败', data: null })
    }
  }

  /** 后台批量软删（0925 P1-4：批量清理空壳/引流资源；软删可经 restore 单条恢复） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/batch-delete',
    summary: '后台批量删除（软删 paranoid，单次上限 100；已删/不存在跳过）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    ids: z.array(z.string()).min(1).max(100)
  }))
  async adminBatchRemove(ctx: Context) {
    try {
      const { ids } = ctx.parsed?.body as { ids: string[] }
      const data = await shareService.adminBatchRemove(ids)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: `批量删除完成：删除 ${data.deleted} 条，跳过 ${data.skipped} 条`, data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '批量删除失败', data: null })
    }
  }

  /** 后台硬删除（2026-09-30：回收站彻底清除；仅限已软删行，连带清理条目/标签/影片边） */
  @routeConfig({
    method: 'delete',
    path: '/admin/share/hard-delete/:id',
    summary: '后台硬删除（物理删除不可恢复；单条显式操作任意状态可删，连带清理关联边）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminHardDelete(ctx: Context) {
    try {
      const id = ctx.params.id
      const res = await shareService.adminHardDelete(id)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '已彻底删除', data: res })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '彻底删除失败', data: null })
    }
  }

  /** 后台批量硬删除（多选；仅已软删行生效，未删/不存在自动跳过） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/batch-hard-delete',
    summary: '后台批量硬删除（物理删除不可恢复；单次上限 100，仅已软删行生效）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    ids: z.array(z.string()).min(1).max(100)
  }))
  async adminBatchHardDelete(ctx: Context) {
    try {
      const { ids } = ctx.parsed?.body as { ids: string[] }
      const data = await shareService.adminBatchHardDelete(ids)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: `彻底删除完成：删除 ${data.deleted} 条，跳过 ${data.skipped} 条`, data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '批量彻底删除失败', data: null })
    }
  }

  // ========== 后台管理：TMDB 富化 ==========

  /** 后台按 IDs 批量富化（管理端多选操作；异步任务，进度走 WS share:tmdb-enrich:{jobId}:*） */

  /**
   * 单资源 AI 识别（2026-10-05）：定向触发 LLM 审查（engine=llm），异步执行——
   * 立即返回 runId，进度/汇总经 WS share:ai-review:<runId>:progress|finished 推送。
   * 运行互斥：已有 AI 审查任务进行中抛错（success=false + msg，前端提示稍后再试）。
   * ids 定向语义与 AiReviewService.runBatch 一致：可救回 failed / content_blocked 等历史行
   */
  @routeConfig({
    method: 'post',
    path: '/admin/share/ai-review/:id',
    summary: '单资源 AI 识别：定向触发 LLM 审查（异步，runId 供 WS 进度订阅）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminAiReview(ctx: Context) {
    try {
      const shareId = String(ctx.params.id || '')
      if (!/^[0-9a-f]{32}$/i.test(shareId)) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '资源 ID 格式非法', data: null })
        return
      }
      const userId = String((ctx as KoaContextWithUser).decode?.id || '') || undefined
      const run = await aiReviewService.startForIds([shareId], { engine: 'llm', userId })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: 'AI 识别已开始', data: run })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.CONFLICT || ResponseCode.INTERNAL_ERROR, msg: getErrorMessage(e) || 'AI 识别触发失败', data: null })
    }
  }

  /** 后台按 IDs 批量富化（管理端多选操作；异步任务，进度走 WS share:tmdb-enrich:{jobId}:*） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/tmdb-enrich/batch-ids',
    summary: '按选中 IDs 批量 TMDB 匹配（异步任务，jobId + WS 进度；单次上限 100）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    ids: z.array(z.string()).min(1).max(100)
  }))
  async adminTmdbEnrichByIds(ctx: Context) {
    try {
      const { ids } = ctx.parsed?.body as any
      // 消息盒子（0925）：任务开始/结束回执投递给触发人
      const start = await tmdbMetaService.startEnrichJobByIds(
        ids,
        String((ctx as KoaContextWithUser).decode?.id || '') || undefined
      )
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: start.jobId ? `已开始匹配 ${start.total} 条` : '没有可匹配的记录',
        data: start
      })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '批量匹配失败', data: null })
    }
  }


  /** 后台单条立即刮削（同步强制重查；source=tmdb 走原精细匹配，anilist/bangumi 走来源搜索取首条） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/meta-enrich/:id',
    summary: '后台单条立即刮削（source=tmdb|anilist|bangumi，返回刮削后的 tmdbMeta）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminMetaEnrichOne(ctx: Context) {
    try {
      const source = (ctx.query.source as string) || 'tmdb'
      const id = ctx.params.id
      const meta =
        source === 'tmdb'
          ? await tmdbMetaService.enrichShareNow(id)
          : await metaMatchService.autoEnrichBySource(
              id,
              source as 'anilist' | 'bangumi' | 'game' | 'googlebooks'
            )
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '刮削完成', data: meta })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '刮削失败', data: null })
    }
  }

  /** 后台批量富化（扫 tmdbMeta 为空的记录；notFound 过期重试不在范围，见交接文档 §4 已知限制） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/tmdb-enrich',
    summary: '后台批量 TMDB 富化（默认 20 条，上限 100）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20)
  }))
  async adminTmdbEnrichBatch(ctx: Context) {
    try {
      const { limit } = (ctx.parsed?.body as any) ?? { limit: 20 }
      const report = await tmdbMetaService.batchEnrich(limit)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '批量富化完成', data: report })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '批量富化失败', data: null })
    }
  }

  // ========== 后台管理：手动匹配影视信息（2026-09-07；2026-09-09 泛化多来源 tmdb/bangumi） ==========

  /** 搜索影视条目（管理端手动匹配用，source 路由到对应 Provider） */
  @routeConfig({
    method: 'get',
    path: '/admin/share/meta-search',
    summary: '搜索影视条目（管理端手动匹配用；source=tmdb|anilist|bangumi 缺省 tmdb）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminTmdbSearch(ctx: Context) {
    try {
      const query = String(ctx.query.query || '').trim()
      const type = (ctx.query.type as string) || 'movie'
      const page = Number(ctx.query.page) || 1
      const source = (ctx.query.source as string) || 'tmdb'

      if (!query) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '请提供搜索关键词', data: null })
        return
      }
      // 0922 T4.2：放行 multi（全平台并行搜索同款；gameProvider 忽略 type，tmdbProvider 接受 multi）
      if (type !== 'movie' && type !== 'tv' && type !== 'multi') {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '类型必须为 movie / tv / multi', data: null })
        return
      }
      if (!isMetaSource(source)) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '来源必须为 tmdb / anilist / bangumi / game', data: null })
        return
      }

      const result = await metaMatchService.search(query, type, page, source)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '搜索成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '搜索失败', data: null })
    }
  }

  /** 全平台并行搜索（管理端手动匹配 2026-09-12 改版：不指定来源/类型，一次搜全部平台，单来源失败不影响整体） */
  @routeConfig({
    method: 'get',
    path: '/admin/share/meta-search-all',
    summary: '全平台并行搜索影视条目（tmdb/anilist/bangumi 同时搜，按来源分组返回，含单来源失败状态）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminTmdbSearchAll(ctx: Context) {
    try {
      const query = String(ctx.query.query || '').trim()
      const page = Number(ctx.query.page) || 1
      if (!query) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '请提供搜索关键词', data: null })
        return
      }
      const result = await metaMatchService.searchAll(query, page)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '搜索成功', data: result })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '搜索失败', data: null })
    }
  }

  /** 手动绑定影视条目（管理端指定 source + externalId + mediaType；2026-10-03 多选：items[0]=主匹配，其余=附加作品边） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/meta-manual-bind',
    summary: '手动绑定影视条目（管理端多选绑定：items[0]=主匹配写资源身份，其余挂附加作品边；绑定后自动匹配跳过）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    shareId: z.string().nonempty(),
    items: z.array(z.object({
      source: z.enum(['tmdb', 'anilist', 'bangumi', 'game', 'googlebooks', 'youku']).optional(),
      externalId: z.number().int().positive(),
      mediaType: z.enum(['movie', 'tv', 'game', 'book'])
    })).min(1).max(10),
    purgeForeignWorks: z.boolean().optional()
  }))
  async adminTmdbManualBind(ctx: Context) {
    try {
      const { shareId, items, purgeForeignWorks } = ctx.parsed?.body as any
      const meta = await metaMatchService.manualBind(shareId, items, { purgeForeignWorks })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '手动绑定成功', data: meta })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '手动绑定失败', data: null })
    }
  }

  /** 设主绑定（管理端把已挂载条目断言为资源主身份；标题跟随该作品，不动归属边） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/meta-set-primary',
    summary: '设主绑定：把资源已挂载的条目断言为资源主身份（写 tmdbMeta/manualMatch，标题跟随，不动归属边）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    shareId: z.string().nonempty(),
    itemId: z.string().nonempty()
  }))
  async adminSetPrimaryItem(ctx: Context) {
    try {
      const { shareId, itemId } = ctx.parsed?.body as any
      const meta = await metaMatchService.setPrimaryByItem(shareId, itemId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '已设为主绑定', data: meta })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '设置主绑定失败', data: null })
    }
  }

  /** 自定义匹配信息（管理端手工填写元数据直接绑定，不经外部平台；source=custom，绑定后自动匹配跳过） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/meta-custom-bind',
    summary: '自定义匹配媒体信息（管理端手工填写元数据直接绑定，source=custom，绑定后自动匹配跳过）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    shareId: z.string().nonempty(),
    title: z.string().nonempty(),
    mediaType: z.enum(['movie', 'tv', 'game', 'book', 'comic', 'software', 'course', 'music', 'other']),
    originalTitle: z.string().optional().nullable(),
    year: z.number().int().min(1900).max(2999).optional().nullable(),
    posterPath: z.string().optional().nullable(),
    overview: z.string().optional().nullable(),
    voteAverage: z.number().min(0).max(10).optional().nullable(),
    genres: z.array(z.string()).max(10).optional(),
    purgeForeignWorks: z.boolean().optional()
  }))
  async adminTmdbCustomBind(ctx: Context) {
    try {
      const { shareId, purgeForeignWorks, ...input } = ctx.parsed?.body as any
      const meta = await metaMatchService.customBind(shareId, input, { purgeForeignWorks })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '自定义匹配成功', data: meta })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '自定义匹配失败', data: null })
    }
  }

  /** 解除绑定（管理端清除手动匹配） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/meta-unbind',
    summary: '解除影视信息绑定（管理端清除手动匹配，恢复自动匹配能力）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    shareId: z.string().nonempty()
  }))
  async adminTmdbUnbind(ctx: Context) {
    try {
      const { shareId } = ctx.parsed?.body as any
      await tmdbMetaService.unbindTmdb(shareId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '已解除绑定', data: null })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '解除绑定失败', data: null })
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
  @middlewares([jwtMust, roleMust('admin')])
  async adminTmdbConfigGet(ctx: Context) {
    try {
      const config = await tmdbMetaService.peekConfig()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取 TMDB 配置成功', data: config })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取 TMDB 配置失败', data: null })
    }
  }

  /** 写入 TMDB 配置（整体覆盖，写后清内存缓存即时生效） */
  @routeConfig({
    method: 'put',
    path: '/admin/share/tmdb-config',
    summary: '写入 TMDB 配置（整体覆盖）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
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
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '保存 TMDB 配置失败', data: null })
    }
  }

  /** TMDB 连通性测试 */
  @routeConfig({
    method: 'post',
    path: '/admin/share/tmdb-config/test',
    summary: 'TMDB 连通性测试（用当前配置请求 /3/configuration）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminTmdbConfigTest(ctx: Context) {
    try {
      const result = await tmdbMetaService.testConfig()
      ctx.body = ctxBody({
        success: result.success,
        code: result.success ? ResponseCode.OK : ResponseCode.BAD_REQUEST,
        msg: result.message,
        data: result
      })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '测试失败', data: null })
    }
  }

  // ========== TMDB 海报代理（image.tmdb.org 本机 DNS 污染/连接重置，经后端固定 IP 直连转发） ==========

  /** 海报图片代理：/api/share/tmdb-image/t/p/w500/xxx.jpg → image.tmdb.org 同路径 */
  @routeConfig({
    method: 'get',
    path: '/share/tmdb-image/:tmdbPath(.*)',
    summary: 'TMDB 图片代理（image.tmdb.org 被污染时由后端 CloudFront 固定 IP 直连转发；path 为 t/p/<size>/<file> 完整图片路径）',
    tags: ['资源分享']
  })
  async tmdbImage(ctx: Context) {
    try {
      const imgPath = String((ctx.params as any).tmdbPath || '')
      // 安全校验：只允许 t/p/<size>/<hash>.<ext> 形态，防 SSRF
      if (!/^t\/p\/[\w-]+\/[\w-]+\.(jpg|png|webp|svg)$/i.test(imgPath)) {
        ctx.status = ResponseCode.BAD_REQUEST
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '非法图片路径' })
        return
      }
      const config = await tmdbMetaService.getConfig()
      // 上游链：b-cdn 直连（image.tmdb.org 的 CNAME 真源，本机实测 10/10 稳定）→
      // 配置的固定 IP → image.tmdb.org 域名（生产出口 DNS 正常时可用）
      const upstreams: string[] = ['tmdb-image-prod.b-cdn.net']
      if (config.fixedIp) upstreams.push(config.fixedIp)
      upstreams.push('image.tmdb.org')
      const fetchOnce = (h: string) =>
        new Promise<{ status: number; body: Buffer; type: string | null }>((resolve, reject) => {
          const req = https.get(
            { host: h, path: `/${imgPath}`, servername: h, headers: { host: 'image.tmdb.org', accept: 'image/*' }, timeout: 12000 },
            res => {
              const chunks: Buffer[] = []
              res.on('data', c => chunks.push(c as Buffer))
              res.on('end', () => resolve({ status: res.statusCode || 502, body: Buffer.concat(chunks), type: (res.headers['content-type'] as string | null) || null }))
            }
          )
          req.on('timeout', () => req.destroy(new Error('上游超时')))
          req.on('error', reject)
        })
      let result: { status: number; body: Buffer; type: string | null } | null = null
      let lastErr: unknown = null
      for (const up of upstreams) {
        try {
          result = await fetchOnce(up)
          if (result.status === 200) break
        } catch (e) {
          lastErr = e
        }
      }
      if (!result || result.status !== 200) {
        ctx.status = (result?.status as number) || 502
        ctx.body = ctxBody({ success: false, code: ctx.status, msg: `TMDB 图片上游不可达${lastErr ? `: ${(lastErr as Error).message?.slice(0, 60)}` : ''}` })
        return
      }
      ctx.set('content-type', result.type || 'image/jpeg')
      ctx.set('cache-control', 'public, max-age=604800')
      ctx.body = result.body
    } catch (e) {
      ctx.status = ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: `海报代理失败: ${e?.message || e}` })
    }
  }

  // ==================== P3 管理端系列归组（admin roleMust）====================

  /** 列出全部系列（含手动/自动建；管理端放开下架系列，公开口径仍仅上架） */
  @routeConfig({
    method: 'get',
    path: '/admin/share/series/list',
    summary: '后台系列列表（管理员，含已下架）',
    tags: ['资源分享-后台', '三级模型']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminSeriesList(ctx: Context) {
    try {
      const q = ctx.query as any
      const data = await filmService.listSeries({
        current: normalizePositiveInt(q.current || q.page, 1),
        size: normalizePositiveInt(q.size, 20, 50),
        keyword: q.keyword ? String(q.keyword) : undefined,
        // 管理端放开下架系列：公开口径隐藏，但管理端必须可见可恢复（2026-09-17 修复）
        includeOfflined: true
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取系列列表成功', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '获取系列列表失败', data: getErrorMessage(e) })
    }
  }

  /** 创建系列（按 name 幂等：存在则返回已有） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/series/create',
    summary: '新建系列（按 name 幂等；管理员手工归组入口）',
    tags: ['资源分享-后台', '三级模型']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    name: z.string().min(1).max(120),
    overview: z.string().max(2000).optional(),
    poster: z.string().max(500).optional(),
    backdrop: z.string().max(500).optional(),
    collectionId: z.number().int().optional().nullable()
  }))
  @responses(commonResponse({ data: z.object({ created: z.boolean(), series: z.object({ id: z.string(), name: z.string() }) }) }))
  async adminSeriesCreate(ctx: Context) {
    try {
      const data = await filmService.createSeries(ctx.parsed?.body as any)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: data.created ? '系列已创建' : '系列已存在', data })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '创建系列失败', data: getErrorMessage(e) })
    }
  }

  /** 把影片挂到系列（或解除：seriesId=null） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/film/:filmId/assign-series',
    summary: '挂载/解除影片的 seriesId（seriesId=null 即解除）',
    tags: ['资源分享-后台', '三级模型']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({ seriesId: z.string().min(32).max(32).nullable() }))
  async adminFilmAssignSeries(ctx: Context) {
    try {
      await filmService.assignFilmToSeries(ctx.params.filmId, (ctx.parsed?.body as any).seriesId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '挂载成功', data: { filmId: ctx.params.filmId, seriesId: (ctx.parsed?.body as any).seriesId } })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '挂载失败', data: getErrorMessage(e) })
    }
  }

  /** 合并系列（src 一并入 dst 后软删） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/series/:srcId/merge-into/:dstId',
    summary: '合并系列：src 影片迁入 dst，合集 id 合并去重，src 软删',
    tags: ['资源分享-后台', '三级模型']
  })
  @middlewares([jwtMust, roleMust('admin')])
  async adminSeriesMerge(ctx: Context) {
    try {
      await filmService.mergeSeries(ctx.params.srcId, ctx.params.dstId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '合并成功', data: null })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '合并失败', data: getErrorMessage(e) })
    }
  }

  /** 系列上架/下架（2026-09-17：补 status 唯一写入口；下架系列公开列表隐藏、管理端可见可恢复） */
  @routeConfig({
    method: 'post',
    path: '/admin/share/series/:id/status',
    summary: '设置系列状态：0=上架 / 1=下架',
    tags: ['资源分享-后台', '三级模型']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(z.object({
    status: z.number().int()
  }))
  @responses(commonResponse({ data: z.object({ id: z.string(), status: z.number() }) }))
  async adminSeriesSetStatus(ctx: Context) {
    try {
      const status = (ctx.parsed?.body as any).status
      await filmService.setSeriesStatus(ctx.params.id, status)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: status === 1 ? '系列已下架' : '系列已上架', data: { id: ctx.params.id, status } })
    } catch (e) {
      ctx.body = ctxBody({ success: false, code: getErrorCode(e), msg: getErrorMessage(e) || '设置系列状态失败', data: getErrorMessage(e) })
    }
  }
}

export { ShareController }