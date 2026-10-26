import { Context, Next } from 'koa'
import { roleService } from '@/service/PermissionService'
import { error, warn as logWarn, detailOnlyLogger } from '@/config/log4j'
import { getTokenFromHeader, jwtDecrypt as jwtDecryption, ResponseCode } from '@/utils'
import { JWTPayload } from '@/types'
import { isDevelopmentEnv } from '@behind/common'

/** 判断是否为本地请求：dev 自动放行仅限回环地址；私网段（192.168/10.x）等同外部网络 */
const isLocal = (ctx: Context): boolean => {
  const ip = ctx.ip || ctx.request.ip || ''
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'
}

/**
 * 角色校验中间件：用户命中任一所需角色即放行
 *
 * 角色制权限模型（2026-09 重构）只有三级访问策略：
 *   public —— 不挂中间件；login —— 仅 jwtMust；admin —— jwtMust + roleMust('admin')
 * 后台管理接口一律 roleMust('admin')，不再维护细粒度权限码
 */
export const roleMust = (...roles: string[]) => {
  return async (ctx: Context, next: Next) => {
    // 开发环境 + 本地访问：直接放行
    if (isDevelopmentEnv() && isLocal(ctx)) {
      detailOnlyLogger.trace(`[roleMust] Dev 本地放行: ${ctx.method} ${ctx.path}, 跳过角色: ${roles.join(', ')}`)
      await next()
      return
    }

    const token = getTokenFromHeader(ctx)
    if (!token) {
      ctx.status = 401
      ctx.body = { code: ResponseCode.UNAUTHORIZED, success: false, msg: '未登录或登录已过期' }
      return
    }

    let userId: string | null = null
    try {
      const payload = jwtDecryption(token) as JWTPayload
      if (payload?.id) userId = String(payload.id)
    } catch (_) {
      // 令牌解析失败（伪造/格式异常）——记 warn 入 app_log 供安全审计（2026-10-26 A2；此前完全静默）
      logWarn(`[roleMust] JWT 解析失败: ${ctx.method} ${ctx.path} ip=${ctx.ip}`)
    }

    if (!userId) {
      ctx.status = 401
      ctx.body = { code: ResponseCode.UNAUTHORIZED, success: false, msg: '未登录或登录已过期' }
      return
    }

    try {
      const userRoles = await roleService.getUserRoleNames(userId)
      const hasRole = roles.some(r => userRoles.includes(r))
      if (!hasRole) {
        ctx.status = 403
        ctx.body = { code: ResponseCode.FORBIDDEN, success: false, msg: `权限不足，需要角色: ${roles.join(', ')}` }
        return
      }
      await next()
    } catch (err) {
      error('角色检查失败:', err)
      ctx.status = 500
      ctx.body = { code: ResponseCode.INTERNAL_ERROR, success: false, msg: '权限检查失败' }
    }
  }
}
