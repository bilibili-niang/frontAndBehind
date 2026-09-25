/**
 * Share 提取码找回 Controller
 *
 * POST /share/passcode-recover — 管理端资源管理页多选资源，批量找回缺失的网盘提取码。
 * 对选中资源逐条执行：空码诊断 → 反搜收录页配对候选码 → 平台 verify 实证 →
 * 实证通过回填 share.extractCode（仅更新仍无码的行，绝不覆盖已有码）。
 * 单条需多次搜索第三方页面（UAPI 聚合搜索 6~20s/次），HTTP 同步必超时，
 * 因此走异步任务模型（对齐 /share/link-check）：立即返回 jobId，
 * 逐条进度经 /ws/realtime 推送：
 *   share:passcode-recovery:{jobId}:progress — 每条处理完成
 *   share:passcode-recovery:{jobId}:finished — 任务结束，负载为完整汇总
 * 订阅需 share:manage 权限（见 main.ts authorizeSubscription）
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { jwtMust } from '@/middleware'
import { roleMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import type { KoaContextWithUser } from '@/types'
import { sharePasscodeRecoveryService } from '@/service/Share/SharePasscodeRecoveryService'

/** 触发提取码找回请求 Body */
export const PasscodeRecoverReq = z.object({
  ids: z.array(z.string()).min(1).max(20).describe('目标资源 ID 列表（管理端多选），单次最多 20 条')
})

class SharePasscodeRecoveryController {
  @routeConfig({
    method: 'post',
    path: '/share/passcode-recover',
    summary: '批量找回缺失的网盘提取码（异步任务，进度经 WS 推送）',
    description: '对选中资源逐条：诊断是否需码 → 反搜第三方收录页配对候选码 → 平台接口实证 → 实证通过回填 extractCode（不覆盖已有码）。支持百度/夸克。',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(PasscodeRecoverReq)
  @responses(commonResponse({
    data: z.object({
      jobId: z.string().describe('找回任务 ID（空字符串 = 目标集没有可处理条目）'),
      total: z.number().int().describe('本次处理条数'),
      reused: z.boolean().describe('是否复用了正在运行的任务')
    })
  }))
  async trigger(ctx: Context) {
    try {
      const data = ctx.parsed?.body as { ids: string[] }
      // 消息盒子（0925）：任务开始/结束回执投递给触发人
      const start = await sharePasscodeRecoveryService.startJob({
        ids: data.ids,
        userId: String((ctx as KoaContextWithUser).decode?.id || '') || undefined
      })
      const msg = start.reused
        ? '已有提码找回任务进行中，已复用该任务'
        : start.jobId
          ? `已开始找回 ${start.total} 条资源的提取码`
          : '选中资源中没有可处理的条目'
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg,
        data: start
      })
    } catch (e: unknown) {
      const error = e as { message?: string }
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.INTERNAL_ERROR,
        msg: getErrorMessage(error),
        data: null
      })
    }
  }
}

export default SharePasscodeRecoveryController
