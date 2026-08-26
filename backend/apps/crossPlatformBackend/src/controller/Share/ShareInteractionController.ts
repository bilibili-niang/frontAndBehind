/**
 * Share Interaction Controller - 收藏 / 点赞 / 评论 / 举报
 *
 * Story: 3.1-3.4
 * Tags: ['资源分享-互动']
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { shareFavoriteService } from '@/service/Share/ShareFavoriteService'
import { shareLikeService } from '@/service/Share/ShareLikeService'
import { shareCommentService } from '@/service/Share/ShareCommentService'
import { shareReportService } from '@/service/Share/ShareReportService'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'

class ShareInteractionController {
  // ========== 收藏 ==========

  @routeConfig({
    method: 'post',
    path: '/share/favorite/:shareId',
    summary: '收藏 toggle（需登录）',
    tags: ['资源分享-互动']
  })
  @middlewares([jwtMust])
  async toggleFavorite(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const shareId = ctx.params.shareId
      const res = await shareFavoriteService.toggle(userId, shareId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '操作成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '操作失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/share/my-favorite',
    summary: '我的收藏列表（需登录）',
    tags: ['资源分享-互动']
  })
  @middlewares([jwtMust])
  async myFavorite(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const q = ctx.query as any
      const result = await shareFavoriteService.myFavorite(userId, {
        current: Number(q.current || 1),
        size: Number(q.size || 20)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取我的收藏成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取我的收藏失败', data: getErrorMessage(e) })
    }
  }

  // ========== 点赞 ==========

  @routeConfig({
    method: 'post',
    path: '/share/like/:shareId',
    summary: '点赞 toggle（需登录）',
    tags: ['资源分享-互动']
  })
  @middlewares([jwtMust])
  async toggleLike(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const shareId = ctx.params.shareId
      const res = await shareLikeService.toggle(userId, shareId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '操作成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '操作失败', data: null })
    }
  }

  // ========== 评论 ==========

  @routeConfig({
    method: 'get',
    path: '/share/comment/:shareId',
    summary: '评论列表（公开）',
    tags: ['资源分享-互动']
  })
  async listComments(ctx: Context) {
    try {
      const shareId = ctx.params.shareId
      const q = ctx.query as any
      const result = await shareCommentService.list(shareId, {
        current: Number(q.current || 1),
        size: Number(q.size || 20)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取评论成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取评论失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/share/comment/:shareId',
    summary: '发表评论（需登录）',
    tags: ['资源分享-互动']
  })
  @middlewares([jwtMust])
  @body(z.object({
    content: z.string().min(1).max(1000),
    parentId: z.string().optional()
  }))
  async createComment(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const shareId = ctx.params.shareId
      const { content, parentId } = ctx.parsed?.body as any
      const res = await shareCommentService.create(userId, shareId, content, parentId)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '评论成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '评论失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/share/comment/delete/:id',
    summary: '删除评论（本人或 admin）',
    tags: ['资源分享-互动']
  })
  @middlewares([jwtMust])
  async deleteComment(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const isAdmin = (ctx as any).state?.user?.role === 'admin' || (ctx as any).user?.role === 'admin'
      const id = ctx.params.id
      const res = await shareCommentService.delete(id, userId, isAdmin)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '删除失败', data: null })
    }
  }

  // ========== 举报 ==========

  @routeConfig({
    method: 'post',
    path: '/share/report/:shareId',
    summary: '举报分享（需登录，达阈值自动下架）',
    tags: ['资源分享-互动']
  })
  @middlewares([jwtMust])
  @body(z.object({
    reason: z.coerce.number().int(),
    description: z.string().max(500).optional()
  }))
  async report(ctx: Context) {
    try {
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const shareId = ctx.params.shareId
      const { reason, description } = ctx.parsed?.body as any
      const res = await shareReportService.create(userId, shareId, reason, description)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '举报成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '举报失败', data: null })
    }
  }

  // ========== 后台管理接口（share:manage） ==========

  @routeConfig({
    method: 'get',
    path: '/admin/share/comment/recent',
    summary: '全站最近评论列表（后台管理）',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async recentComments(ctx: Context) {
    try {
      const q = ctx.query as any
      const result = await shareCommentService.recent({
        current: Number(q.current || 1),
        size: Number(q.size || 20)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取最近评论成功', data: result })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '获取失败', data: null })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/admin/share/report/pending',
    summary: '后台举报队列',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async pendingReports(ctx: Context) {
    try {
      const q = ctx.query as any
      const result = await shareReportService.listPending({
        current: Number(q.current || 1),
        size: Number(q.size || 20)
      })
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取举报队列成功', data: result })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取举报队列失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'post',
    path: '/admin/share/report/handle/:id',
    summary: '后台处理举报',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  @body(z.object({ action: z.enum(['handled', 'ignored']) }))
  async handleReport(ctx: Context) {
    try {
      const id = ctx.params.id
      const { action } = ctx.parsed?.body as any
      const res = await shareReportService.handle(id, action)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '处理成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '处理失败', data: null })
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/admin/share/comment/delete/:id',
    summary: '后台删除评论',
    tags: ['资源分享-后台']
  })
  @middlewares([jwtMust, permissionMust('share:manage')])
  async adminDeleteComment(ctx: Context) {
    try {
      const id = ctx.params.id
      const isAdmin = (ctx as any).state?.user?.role === 'admin' || (ctx as any).user?.role === 'admin'
      const userId = (ctx as any).state?.user?.id || (ctx as any).user?.id
      const res = await shareCommentService.delete(id, userId, isAdmin)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '删除评论成功', data: res })
    } catch (e: any) {
      ctx.body = ctxBody({ success: false, code: e?.code || ResponseCode.INTERNAL_ERROR, msg: e?.message || '删除评论失败', data: null })
    }
  }
}

export { ShareInteractionController }