/**
 * Share 文件树刷新 Controller
 *
 * POST /share/file-tree/refresh — 管理端手动触发网盘分享文件树重新探测（异步任务）
 * 探测结果只写回 share.fileTree 列（不触碰 linkStatus 等健康字段）
 * 立即返回 jobId；逐条进度经 /ws/realtime 推送：
 *   share:file-tree-refresh:{jobId}:progress — 每条刷新完成
 *   share:file-tree-refresh:{jobId}:finished — 任务结束，负载为完整汇总
 * 订阅需 share:manage 权限（见 main.ts authorizeSubscription）
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { BusinessError } from '@behind/utils'
import { commonResponse } from '@/controller/common'
import { jwtMust } from '@/middleware'
import { roleMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import type { KoaContextWithUser } from '@/types'
import { shareFileTreeService } from '@/service/Share/ShareFileTreeService'
import { getQuarkPlayUrl, takeStreamTicket, openPlayStream } from '@/service/Share/QuarkPlayService'
import { Readable } from 'node:stream'

/** 触发文件树刷新请求 Body（ids 精确指定，或 scope=stale 批刷旧树） */
export const TriggerFileTreeRefreshReq = z.object({
  ids: z.array(z.string()).min(1).max(50).optional().describe('资源 ID 列表（单条复刷传 1 个，上限 50；优先于 scope）'),
  scope: z.enum(['stale', 'noTree', 'noFid']).optional().describe("stale=重刷旧树；noTree=为从未建树的活链首次建树（item 化补树，上限 500）；noFid=重爬有树缺 fid 的夸克资源（在线播放配套，定量 limit）"),
  platform: z.string().optional().describe('stale 模式平台过滤（如 BAIDU）'),
  before: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('stale 模式探测时间阈值 YYYY-MM-DD（缺省 7 天前）'),
  limit: z.number().int().min(1).max(1000).optional().describe('noFid 模式定量条数（缺省整批 1000）'),
  concurrency: z.number().int().min(1).max(8).optional().describe('并发道数（1~8，缺省 1 串行；每道各自限速防风控）')
})
/** refine 产生的 ZodEffects 无法传给 @body（要求 ZodObject），互斥校验在 handler 内手工执行 */
export function assertFileTreeRefreshInput(input: { ids?: string[]; scope?: 'stale' | 'noTree' | 'noFid' }): void {
  if (!input.ids?.length && input.scope !== 'stale' && input.scope !== 'noTree' && input.scope !== 'noFid') {
    throw new BusinessError('ids 与 scope（stale|noTree|noFid）必须传其一')
  }
}

class ShareFileTreeController {
  @routeConfig({
    method: 'post',
    path: '/share/file-tree/refresh',
    summary: '手动触发网盘分享文件树重新探测（异步任务，进度经 WS 推送；只更新 fileTree 列）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(TriggerFileTreeRefreshReq)
  @responses(commonResponse({
    data: z.object({
      jobId: z.string().describe('刷新任务 ID（空字符串 = 没有待处理条目）'),
      total: z.number().int().describe('本次刷新条数'),
      reused: z.boolean().describe('是否复用了正在运行的任务')
    })
  }))
  async trigger(ctx: Context) {
    try {
      const data = ctx.parsed?.body as any
      assertFileTreeRefreshInput(data)
      const start = await shareFileTreeService.startJob({
        ids: data.ids,
        scope: data.scope,
        platform: data.platform,
        before: data.before,
        limit: data.limit,
        concurrency: data.concurrency,
        // 消息盒子（0925）：任务开始/结束回执投递给触发人
        userId: String((ctx as KoaContextWithUser).decode?.id || '') || undefined
      })
      const msg = start.reused
        ? '已有文件树刷新任务进行中，已复用该任务'
        : start.jobId
          ? `已开始刷新 ${start.total} 条文件树`
          : '没有可刷新的资源'
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg,
        data: start
      })
    } catch (e: unknown) {
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: getErrorMessage(e) || '文件树刷新失败',
        data: null
      })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/share/file-tree/play-url/:shareId',
    summary: '取夸克分享内指定文件的在线播放地址（转存直链方案：directUrl 直连优先 + proxyUrl 代理降级）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @responses(commonResponse({
    data: z.object({
      directUrl: z.string().describe('夸克 CDN 原画直链（video/mp4，浏览器可直拉；video 需 no-referrer）'),
      proxyUrl: z.string().describe('后端流代理端点（直连失败降级用，票据 5 分钟有效）'),
      name: z.string().describe('文件名'),
      duration: z.number().nullable().describe('视频时长（秒，接口未给为 null）'),
      resolution: z.string().nullable().describe('分辨率档位（原画）')
    })
  }))
  async playUrl(ctx: Context) {
    try {
      const { shareId } = ctx.params as { shareId: string }
      const fid = String((ctx.query as Record<string, unknown>).fid || '')
      if (!fid) throw new BusinessError('fid 必传（文件树节点 fid）')
      const data = await getQuarkPlayUrl(shareId, fid)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取播放地址成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: getErrorMessage(e) || '获取播放地址失败',
        data: null
      })
    }
  }

  /**
   * 播放流代理端点：校验 play-url 下发的短期票据 → 后端带配置 cookie 从夸克 CDN
   * 拉流并 pipe 给浏览器（Range 透传，支持拖动）。浏览器跨站直连 CDN 会因
   * SameSite cookie 不携带被 checkplay 拒（auth not found 403），代理是唯一稳定通路。
   */
  @routeConfig({
    method: 'get',
    path: '/share/file-tree/play-stream/:shareId',
    summary: '夸克播放流代理（短期票据鉴权；Range 透传支持拖动）',
    tags: ['资源分享']
  })
  // ⚠️ 不挂 jwtMust：video 标签请求带不了 JWT（token 在 localStorage）——鉴权走票据（st）
  async playStream(ctx: Context) {
    try {
      const { shareId } = ctx.params as { shareId: string }
      const fid = String((ctx.query as Record<string, unknown>).fid || '')
      const st = String((ctx.query as Record<string, unknown>).st || '')
      const ticket = takeStreamTicket(st)
      if (!ticket || ticket.shareId !== shareId || !fid) {
        ctx.status = 403
        ctx.body = { success: false, msg: '播放票据无效或已过期，请重新点击播放' }
        return
      }
      const upstream = await openPlayStream(shareId, fid, ctx.headers.range)
      ctx.status = upstream.status
      ctx.set('Content-Type', upstream.headers.get('content-type') || 'video/mp4')
      ctx.set('Accept-Ranges', 'bytes')
      const contentRange = upstream.headers.get('content-range')
      if (contentRange) ctx.set('Content-Range', contentRange)
      const contentLength = upstream.headers.get('content-length')
      if (contentLength) ctx.set('Content-Length', contentLength)
      ctx.body = upstream.body ? Readable.fromWeb(upstream.body as any) : null
    } catch (e: unknown) {
      ctx.status = 502
      ctx.body = { success: false, msg: getErrorMessage(e) || '播放流获取失败' }
    }
  }
}

export { ShareFileTreeController }
