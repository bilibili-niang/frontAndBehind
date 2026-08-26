import { Context } from 'koa'
import { body, routeConfig, responses, ParsedArgs, middlewares } from 'koa-swagger-decorator'
import { permissionService } from '@/service/PermissionService'
import { successResponse, errorResponse, formatError, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { CreatePermissionReq, UpdatePermissionReq, CheckPermissionReq } from './type'

/**
 * 权限 Controller
 * 处理权限相关的 HTTP 请求
 */
class PermissionController {
  /**
   * 获取当前用户权限
   */
  @routeConfig({
    method: 'get',
    path: '/permission/current',
    summary: '获取当前用户权限',
    tags: ['权限管理'],
    description: '获取当前登录用户的权限列表和菜单'
  })
  @middlewares([jwtMust])
  async getCurrentPermissions(ctx: Context) {
    try {
      const userId = ctx.state.user?.id
      if (!userId) {
        ctx.body = errorResponse('未登录', ResponseCode.UNAUTHORIZED)
        return
      }

      const permissions = await permissionService.getUserPermissions(userId)
      ctx.body = successResponse(permissions)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 检查权限
   */
  @routeConfig({
    method: 'post',
    path: '/permission/check',
    summary: '检查权限',
    tags: ['权限管理'],
    description: '检查当前用户是否有指定权限'
  })
  @middlewares([jwtMust])
  @body(CheckPermissionReq)
  async checkPermission(ctx: Context) {
    try {
      const userId = ctx.state.user?.id
      if (!userId) {
        ctx.body = errorResponse('未登录', ResponseCode.UNAUTHORIZED)
        return
      }

      const { permission } = ctx.request.body as { permission: string }
      const hasPermission = await permissionService.hasPermission(userId, permission)

      ctx.body = successResponse({ hasPermission })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 获取所有权限
   * list 接口存在自举问题：自身需要 permission:list 权限，非管理员永远看不到自己的权限列表
   * v4 协调方案：仅用 jwtMust 单中间件，接口内部通过 isAdmin / hasRole('admin') 二次判断
   *   - admin 返回全表
   *   - 非 admin 仅返回当前用户可见的权限码（不暴露全表）
   */
  @routeConfig({
    method: 'get',
    path: '/permission/list',
    summary: '获取权限列表',
    tags: ['权限管理'],
    description: '获取所有权限列表（管理员返回全表；非管理员仅返回可见权限码）'
  })
  @middlewares([jwtMust])
  async getPermissionList(ctx: Context) {
    try {
      const userInfo = (ctx.state.user || {}) as {
        id?: string
        isAdmin?: boolean
        roles?: string[]
      }
      const userId = userInfo.id
      if (!userId) {
        ctx.body = errorResponse('未登录', ResponseCode.UNAUTHORIZED)
        return
      }

      const isAdmin = userInfo.isAdmin || (userInfo.roles || []).includes('admin')
      if (isAdmin) {
        const allPermissions = await permissionService.getAllPermissions()
        ctx.body = successResponse(allPermissions)
        return
      }

      // 非 admin：仅返回可见权限码，避免自举 + 不暴露全表
      const permissionCodes = await permissionService.getPermissionsByUserId(userId)
      ctx.body = successResponse(permissionCodes)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 创建权限
   */
  @routeConfig({
    method: 'post',
    path: '/permission/create',
    summary: '创建权限',
    tags: ['权限管理'],
    description: '创建新权限'
  })
  @middlewares([jwtMust, permissionMust('permission:create')])
  @body(CreatePermissionReq)
  async createPermission(ctx: Context) {
    try {
      const data = ctx.request.body
      const permission = await permissionService.createPermission(data as any)
      ctx.body = successResponse(permission, '创建权限成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  /**
   * 更新权限
   */
  @routeConfig({
    method: 'put',
    path: '/permission/update/:id',
    summary: '更新权限',
    tags: ['权限管理'],
    description: '更新权限信息'
  })
  @middlewares([jwtMust, permissionMust('permission:update')])
  @body(UpdatePermissionReq)
  async updatePermission(ctx: Context) {
    try {
      const { id } = ctx.params
      const data = ctx.request.body
      await permissionService.updatePermission(id, data as any)
      ctx.body = successResponse(null, '更新权限成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  /**
   * 删除权限
   */
  @routeConfig({
    method: 'delete',
    path: '/permission/delete/:id',
    summary: '删除权限',
    tags: ['权限管理'],
    description: '删除权限'
  })
  @middlewares([jwtMust, permissionMust('permission:delete')])
  async deletePermission(ctx: Context) {
    try {
      const { id } = ctx.params
      await permissionService.deletePermission(id)
      ctx.body = successResponse(null, '删除权限成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }
}

export { PermissionController }
