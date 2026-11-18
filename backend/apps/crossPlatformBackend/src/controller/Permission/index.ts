import { Context } from 'koa'
import { routeConfig, middlewares, z } from 'koa-swagger-decorator'
import { roleService } from '@/service/PermissionService'
import { permissionRepository } from '@/repository/PermissionRepository'
import { successResponse, errorResponse, ctxBody, formatError, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permMust } from '@/middleware/permission'
import { normalizePositiveInt } from '@behind/common'

/** 权限管理码（本身作为权限点入树，module=permission；admin 短路不受影响） */
const PERMISSION_MANAGE = 'permission:manage'

/**
 * 权限 Controller（权限体系重建 2026-11-18，.docs/11-18/权限体系重建需求文档.md §5.4）
 *
 * 双轨共存：/permission/current（jwtMust，登录即可）向后兼容扩展；
 * 配置端五接口统一 [jwtMust, permMust('permission:manage')]。
 */
class PermissionController {
  /**
   * 获取当前用户角色 + 权限码（扩展返回，roles 字段保留向后兼容）
   */
  @routeConfig({
    method: 'get',
    path: '/permission/current',
    summary: '获取当前用户角色与权限码',
    tags: ['权限管理'],
    description: '返回 { roles, permissions, isSuperAdmin }；permissions 为权限码并集（admin 超管前端短路）'
  })
  @middlewares([jwtMust])
  async getCurrentPermissions(ctx: Context) {
    try {
      const userId = ctx.state.user?.id
      if (!userId) {
        ctx.body = errorResponse('未登录', ResponseCode.UNAUTHORIZED)
        return
      }

      const [roles, isSuperAdmin] = await Promise.all([
        roleService.getUserRoleNames(String(userId)),
        roleService.isSuperAdmin(String(userId))
      ])
      // admin 超管前端 hasPermission 恒 true，无需下发全量码
      const permissions = isSuperAdmin ? [] : await roleService.getUserPermissionCodes(String(userId))
      ctx.body = successResponse({ roles, permissions, isSuperAdmin })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 完整权限树（配置端）
   */
  @routeConfig({
    method: 'get',
    path: '/permission/tree',
    summary: '获取完整权限树',
    tags: ['权限管理'],
    description: 'module → type 分组 → 叶子；只含启用权限点，action 叶子带 apiBound 标注'
  })
  @middlewares([jwtMust, permMust(PERMISSION_MANAGE)])
  async getPermissionTree(ctx: Context) {
    try {
      const tree = await roleService.getPermissionTree()
      ctx.body = successResponse(tree)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 角色已授权 permissionId 集合
   */
  @routeConfig({
    method: 'get',
    path: '/permission/role/:roleId',
    summary: '获取角色已授权权限点',
    tags: ['权限管理'],
    description: '返回该角色的 permissionId 集合（配置端回显）'
  })
  @middlewares([jwtMust, permMust(PERMISSION_MANAGE)])
  async getRolePermissions(ctx: Context) {
    try {
      const roleId = ctx.params?.roleId
      if (!roleId) {
        ctx.body = errorResponse('缺少 roleId', ResponseCode.BAD_REQUEST)
        return
      }
      const permissionIds = await roleService.getRolePermissionIds(String(roleId))
      ctx.body = successResponse({ permissionIds })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 角色授权保存（事务全量替换 + action/section → 同域 page 依赖补齐）
   */
  @routeConfig({
    method: 'put',
    path: '/permission/role/:roleId',
    summary: '保存角色权限授权',
    tags: ['权限管理'],
    description: '只提交叶子 permissionId；父级分组不入库；依赖补齐由后端完成'
  })
  @middlewares([jwtMust, permMust(PERMISSION_MANAGE)])
  async putRolePermissions(ctx: Context) {
    try {
      const roleId = ctx.params?.roleId
      if (!roleId) {
        ctx.body = errorResponse('缺少 roleId', ResponseCode.BAD_REQUEST)
        return
      }
      const body = (ctx.request.body || {}) as { permissionIds?: unknown }
      const permissionIds = Array.isArray(body.permissionIds)
        ? body.permissionIds.filter((v): v is string => typeof v === 'string')
        : null
      if (permissionIds === null) {
        ctx.body = errorResponse('permissionIds 必须为字符串数组', ResponseCode.BAD_REQUEST)
        return
      }
      await roleService.assignPermissionsToRole(String(roleId), permissionIds)
      ctx.body = successResponse(null, '角色授权保存成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 前端 manifest 幂等同步
   */
  @routeConfig({
    method: 'post',
    path: '/permission/sync-frontend',
    summary: '同步前端权限清单',
    tags: ['权限管理'],
    description: '幂等 upsert permission-manifest.json（pages/sections/actions → type 1/2/3，source=auto）'
  })
  @middlewares([jwtMust, permMust(PERMISSION_MANAGE)])
  async syncFrontend(ctx: Context) {
    try {
      const manifest = (ctx.request.body || {}) as Record<string, unknown>
      const result = await roleService.syncFrontendManifest(manifest as any)
      ctx.body = successResponse(result, `同步完成：新建 ${result.created}，纠正 ${result.updated}`)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 权限点分页列表（运维排查：查码 / source / 停用定位）
   */
  @routeConfig({
    method: 'get',
    path: '/permission/list',
    summary: '权限点分页列表',
    tags: ['权限管理'],
    description: '含停用权限点；按 module/type/status/code 筛选',
    request: {
      query: z.object({
        size: z.coerce.number().default(20),
        current: z.coerce.number().default(1),
        module: z.string().optional(),
        type: z.coerce.number().optional(),
        status: z.coerce.number().optional(),
        code: z.string().optional()
      })
    }
  })
  @middlewares([jwtMust, permMust(PERMISSION_MANAGE)])
  async getPermissionList(ctx: Context) {
    try {
      const query = (ctx.parsed?.query || ctx.request.query || {}) as Record<string, unknown>
      const size = normalizePositiveInt(query.size, 20, 100)
      const current = normalizePositiveInt(query.current, 1)
      const result = await permissionRepository.findByCriteria(
        {
          module: query.module ? String(query.module) : undefined,
          type: query.type !== undefined && query.type !== '' ? Number(query.type) : undefined,
          status: query.status !== undefined && query.status !== '' ? Number(query.status) : undefined,
          code: query.code ? String(query.code) : undefined
        },
        current,
        size
      )
      ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取权限点列表成功', data: result })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }
}

export { PermissionController }
