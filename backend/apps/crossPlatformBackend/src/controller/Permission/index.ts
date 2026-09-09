import { Context } from 'koa'
import { routeConfig, middlewares } from 'koa-swagger-decorator'
import { roleService } from '@/service/PermissionService'
import { successResponse, errorResponse, formatError, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'

/**
 * 权限 Controller（角色制权限模型，2026-09 重构）
 *
 * 细粒度权限 CRUD 已随 permissions 表一并移除，
 * 仅保留 /permission/current 供前端拉取当前用户角色。
 */
class PermissionController {
  /**
   * 获取当前用户角色
   */
  @routeConfig({
    method: 'get',
    path: '/permission/current',
    summary: '获取当前用户角色',
    tags: ['权限管理'],
    description: '获取当前登录用户的角色列表'
  })
  @middlewares([jwtMust])
  async getCurrentPermissions(ctx: Context) {
    try {
      const userId = ctx.state.user?.id
      if (!userId) {
        ctx.body = errorResponse('未登录', ResponseCode.UNAUTHORIZED)
        return
      }

      const roles = await roleService.getUserRoleNames(userId)
      ctx.body = successResponse({ roles })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }
}

export { PermissionController }
