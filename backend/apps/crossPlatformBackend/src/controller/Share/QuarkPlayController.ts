/**
 * 夸克播放配置 Controller（2026-10-06 设置页入口）
 *
 * GET /api/admin/share/quark-play-config — 读配置状态（cookie 脱敏回显，不回全量）
 * PUT /api/admin/share/quark-play-config — 保存整串 cookie（全量替换）
 */

import { body, middlewares, responses, routeConfig, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { commonResponse } from '@/controller/common'
import { jwtMust } from '@/middleware'
import { roleMust } from '@/middleware/permission'
import { getErrorMessage } from '@/types/controller'
import { getQuarkPlayCookieConfig, maskCookie, saveQuarkPlayCookie } from '@/service/Share/QuarkPlayService'

const SaveQuarkPlayCookieReq = z.object({
  cookie: z.string().min(1).max(8000).describe('夸克网页版登录 cookie 整串（浏览器 F12 → Network → drive 请求 → Cookie 请求头）')
})

class QuarkPlayController {
  @routeConfig({
    method: 'get',
    path: '/admin/share/quark-play-config',
    summary: '读夸克播放 cookie 配置状态（脱敏回显，不回全量）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @responses(commonResponse({
    data: z.object({
      configured: z.boolean(),
      cookiePreview: z.string().describe('脱敏预览（前6...后4 + 字符数）；未配置为空串'),
      updatedAt: z.string().nullable()
    })
  }))
  async show(ctx: Context) {
    try {
      const config = await getQuarkPlayCookieConfig()
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '获取配置成功',
        data: {
          configured: Boolean(config.cookie),
          cookiePreview: maskCookie(config.cookie),
          updatedAt: config.updatedAt ? new Date(config.updatedAt).toISOString() : null
        }
      })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: getErrorMessage(e) || '获取配置失败', data: null })
    }
  }

  @routeConfig({
    method: 'put',
    path: '/admin/share/quark-play-config',
    summary: '保存夸克播放登录 cookie（全量替换；浏览器 F12 复制整串）',
    tags: ['资源分享']
  })
  @middlewares([jwtMust, roleMust('admin')])
  @body(SaveQuarkPlayCookieReq)
  @responses(commonResponse({
    data: z.object({
      configured: z.boolean(),
      cookiePreview: z.string()
    })
  }))
  async save(ctx: Context) {
    try {
      const data = ctx.parsed?.body as { cookie: string }
      await saveQuarkPlayCookie(data.cookie)
      const config = await getQuarkPlayCookieConfig()
      ctx.body = ctxBody({
        success: true,
        code: ResponseCode.OK,
        msg: '夸克播放 cookie 已保存',
        data: { configured: true, cookiePreview: maskCookie(config.cookie) }
      })
    } catch (e: unknown) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: getErrorMessage(e) || '保存配置失败', data: null })
    }
  }
}

export { QuarkPlayController }
