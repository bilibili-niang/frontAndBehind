import { Context } from 'koa'
import { body, routeConfig, middlewares, z } from 'koa-swagger-decorator'
import { permissionService } from '@/service/PermissionService'
import { successResponse, errorResponse, ctxBody, formatError, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { CreateRoleReq, UpdateRoleReq, AssignRoleReq } from './type'
import { normalizePositiveInt } from '@behind/common'

class RoleController {
  @routeConfig({
    method: 'get',
    path: '/role/list',
    summary: '获取角色列表',
    tags: ['角色管理'],
    description: '获取角色列表（分页）',
    request: {
      query: z.object({
        size: z.coerce.number().default(20).transform((v) => normalizePositiveInt(v, 20)),
        current: z.coerce.number().default(1).transform((v) => normalizePositiveInt(v, 1)),
        page: z.coerce.number().optional()
      })
    }
  })
  @middlewares([jwtMust])
  async getRoleList(ctx: Context) {
    try {
      const { size, current, page } = ctx.parsed?.query as { size: number; current: number; page?: number }
      const cur = Number(page) > 0 ? Number(page) : Number(current)
      const result = await permissionService.getRoleList({}, cur, Number(size))
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取角色列表成功', data: result })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  @routeConfig({
    method: 'post',
    path: '/role/create',
    summary: '创建角色',
    tags: ['角色管理'],
    description: '创建新角色'
  })
  @middlewares([jwtMust, permissionMust('role:create')])
  @body(CreateRoleReq)
  async createRole(ctx: Context) {
    try {
      const data = ctx.request.body
      const role = await permissionService.createRole(data as any)
      ctx.body = successResponse(role, '创建角色成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  @routeConfig({
    method: 'put',
    path: '/role/update/:id',
    summary: '更新角色',
    tags: ['角色管理'],
    description: '更新角色信息'
  })
  @middlewares([jwtMust, permissionMust('role:update')])
  @body(UpdateRoleReq)
  async updateRole(ctx: Context) {
    try {
      const { id } = ctx.params
      const data = ctx.request.body
      const role = await permissionService.updateRole(id, data as any)
      ctx.body = successResponse(role, '更新角色成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  @routeConfig({
    method: 'delete',
    path: '/role/delete/:id',
    summary: '删除角色',
    tags: ['角色管理'],
    description: '删除角色'
  })
  @middlewares([jwtMust, permissionMust('role:delete')])
  async deleteRole(ctx: Context) {
    try {
      const { id } = ctx.params
      const result = await permissionService.deleteRole(id)
      ctx.body = successResponse({ success: result }, '删除角色成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  @routeConfig({
    method: 'post',
    path: '/role/assign',
    summary: '为用户分配角色',
    tags: ['角色管理'],
    description: '为用户分配角色'
  })
  @middlewares([jwtMust, permissionMust('role:assign')])
  @body(AssignRoleReq)
  async assignRolesToUser(ctx: Context) {
    try {
      const { userId, roleIds } = ctx.request.body as { userId: string; roleIds: string[] }
      await permissionService.assignRolesToUser(userId, roleIds)
      ctx.body = successResponse(null, '分配角色成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  @routeConfig({
    method: 'get',
    path: '/role/user/:userId',
    summary: '获取用户角色',
    tags: ['角色管理'],
    description: '获取指定用户的角色列表'
  })
  @middlewares([jwtMust])
  async getUserRoles(ctx: Context) {
    try {
      const { userId } = ctx.params
      const roles = await permissionService.getUserRoles(userId)
      ctx.body = successResponse(roles)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  @routeConfig({
    method: 'post',
    path: '/role/permission',
    summary: '为角色分配权限',
    tags: ['角色管理'],
    description: '为角色分配权限'
  })
  @middlewares([jwtMust, permissionMust('role:permission')])
  async assignPermissionsToRole(ctx: Context) {
    try {
      const { roleId, permissionIds } = ctx.request.body as { roleId: string; permissionIds: string[] }
      await permissionService.assignPermissionsToRole(roleId, permissionIds)
      ctx.body = successResponse(null, '分配权限成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  @routeConfig({
    method: 'get',
    path: '/role/permission/:roleId',
    summary: '获取角色权限',
    tags: ['角色管理'],
    description: '获取角色的权限列表'
  })
  @middlewares([jwtMust])
  async getRolePermissions(ctx: Context) {
    try {
      const { roleId } = ctx.params
      const permissions = await permissionService.getRolePermissions(roleId)
      ctx.body = successResponse(permissions)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }
}

export { RoleController }
