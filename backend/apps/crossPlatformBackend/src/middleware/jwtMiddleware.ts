import { Context, Next } from 'koa'
import { ctxBody, jwtDecrypt as jwtDecryption, getTokenFromHeader, ResponseCode } from '@/utils'
import User from '@/schema/user'
import { JWTPayload, KoaContextWithUser } from '@/types'
import { isDevelopmentEnv } from '@behind/common'
import { detailOnlyLogger } from '@/config/log4j'

// 需要鉴权的路由占位（如需基于路径开关鉴权可使用）
export let needAuthRouters: string[] = []

/** 判断是否为本地请求：dev 自动放行仅限回环地址；私网段（192.168/10.x）等同外部网络，
 *  否则服务监听 0.0.0.0 时局域网内任意设备可无 token 提权为 admin */
const isLocal = (ctx: Context): boolean => {
  const ip = ctx.ip || ctx.request.ip || ''
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'
}

// 全局中间件：如果请求头中携带了 token，则解密并把用户信息挂到 ctx 上
// 不强制要求存在 token（由路由级 jwtMust 进行强校验）
export const jwtMiddleware = async (ctx: Context, next: Next) => {
  try {
    const token = getTokenFromHeader(ctx)
    if (token) {
      try {
        const payload = jwtDecryption(token) as JWTPayload
        ;(ctx as KoaContextWithUser).decode = payload
        const userId = payload?.id
        if (userId) {
          const user = await User.findOne({ where: { id: String(userId) }, raw: true })
          if (user) {
            ;(ctx as KoaContextWithUser).user = user
            ctx.state.user = user
          }
        }
      } catch (_) {
        // 忽略解密错误，交由路由级 jwtMust 处理
      }
    }
  } finally {
    await next()
  }
}

const unauthorized = (ctx: Context, msg: string) => {
  ctx.status = 401
  ctx.body = ctxBody({ success: false, code: ResponseCode.UNAUTHORIZED, msg, data: null })
}

// 路由级强鉴权：必须携带有效 token，且用户存在
// 优先复用全局 jwtMiddleware 已解析的结果，避免重复解密和查库
// 开发环境 + 本地访问时自动放行（使用 admin 用户）
export const jwtMust = async (ctx: Context, next: Next) => {
  const existingUser = (ctx as KoaContextWithUser).user
  const existingDecode = (ctx as KoaContextWithUser).decode

  if (existingUser && existingDecode) {
    ctx.state.user = existingUser
    await next()
    return
  }

  // 开发环境 + 本地访问：自动使用 isAdmin=1 的任一用户放行（不依赖 userName='admin' 字面值）
  if (isDevelopmentEnv() && isLocal(ctx)) {
    try {
      const adminUser = await User.findOne({ where: { isAdmin: 1 }, raw: true })
      if (adminUser) {
        ;(ctx as KoaContextWithUser).user = adminUser
        ;(ctx as KoaContextWithUser).decode = { id: (adminUser as any).id }
        ctx.state.user = adminUser
        detailOnlyLogger.trace(`[jwtMust] Dev 本地放行: ${ctx.method} ${ctx.path}`)
        await next()
        return
      }
    } catch (e) {
      // 查询失败则继续正常鉴权流程
    }
  }

  const token = getTokenFromHeader(ctx)
  if (!token) {
    unauthorized(ctx, '未登录或缺少凭证')
    return
  }
  try {
    const payload = jwtDecryption(token) as JWTPayload
    const userId = payload?.id
    if (!userId) {
      unauthorized(ctx, '登录状态异常：缺少用户ID')
      return
    }
    const user = await User.findOne({ where: { id: String(userId) }, raw: true })
    if (!user) {
      unauthorized(ctx, '用户不存在或已删除')
      return
    }
    ;(ctx as KoaContextWithUser).decode = payload
    ;(ctx as KoaContextWithUser).user = user
    ctx.state.user = user
    await next()
  } catch (_) {
    unauthorized(ctx, '登录凭证无效或已过期')
  }
}
