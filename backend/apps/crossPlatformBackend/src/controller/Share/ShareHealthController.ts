/**
 * ShareHealth Controller - 资源健康度日报查询（R11）
 *
 * 管理端两个只读接口：最新快照 + 趋势分页。
 * Tags: ['资源健康度']
 */

import { Context } from 'koa'
import { middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { shareHealthService } from '@/service/Share/ShareHealthService'
import { jwtMust } from '@/middleware'
import { roleMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'

class ShareHealthController {
  @routeConfig({
    method: 'get',
    path: '/admin/share-health/latest',
    summary: '最新健康度快照（无快照时现场采集，persisted=false 表示未落库）',
    tags: ['资源健康度']
  })
  @responses(commonResponse({ data: z.object({ statDate: z.string(), metrics: z.any(), persisted: z.boolean() }) }))
  @middlewares([jwtMust, roleMust('admin')])
  async latest(ctx: Context) {
    try {
      const data = await shareHealthService.latest()
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取最新快照成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取最新快照失败', data: getErrorMessage(e) })
    }
  }

  @routeConfig({
    method: 'get',
    path: '/admin/share-health/snapshots',
    summary: '健康度快照趋势分页（新 → 旧）',
    tags: ['资源健康度']
  })
  @responses(commonResponse({ data: z.object({ records: z.array(z.any()), total: z.number(), current: z.number(), size: z.number(), pages: z.number() }) }))
  @middlewares([jwtMust, roleMust('admin')])
  async snapshots(ctx: Context) {
    try {
      const q = ctx.query as any
      const current = Math.max(1, Math.floor(Number(q.current) || 1))
      const size = Math.min(100, Math.max(1, Math.floor(Number(q.size) || 20)))
      const data = await shareHealthService.listSnapshots(current, size)
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取快照列表成功', data })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '获取快照列表失败', data: getErrorMessage(e) })
    }
  }
}

export default ShareHealthController
