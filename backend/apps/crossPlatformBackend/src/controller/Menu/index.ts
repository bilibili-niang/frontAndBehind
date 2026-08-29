import { Context } from 'koa'
import { body, routeConfig, middlewares, z } from 'koa-swagger-decorator'
import { permissionService } from '@/service/PermissionService'
import { menuRepository } from '@/repository/MenuRepository'
import { successResponse, errorResponse, ctxBody, formatError, ResponseCode } from '@/utils'
import { jwtMust } from '@/middleware'
import { permissionMust } from '@/middleware/permission'
import { CreateMenuReq, UpdateMenuReq, MenuListQuery } from './type'
import Menu from '@/schema/menu'

/**
 * 菜单树节点
 */
interface MenuTreeNode {
  id: string
  name: string
  path: string
  component: string
  icon: string
  permission: string
  sort: number
  hidden: boolean
  keepAlive: boolean
  status: number
  parentId: string | null
  children: MenuTreeNode[]
}

/**
 * 构建菜单树
 * @param menus 扁平菜单列表
 * @param parentId 父菜单ID
 * @returns 菜单树
 */
function buildMenuTree(menus: Menu[], parentId: string | null = null): MenuTreeNode[] {
  const result: MenuTreeNode[] = []

  for (const menu of menus) {
    const menuParentId = menu.parentId || null
    if (menuParentId === parentId) {
      const children = buildMenuTree(menus, menu.id)
      result.push({
        id: menu.id,
        name: menu.name,
        path: menu.path || '',
        component: menu.component || '',
        icon: menu.icon || '',
        permission: menu.permission || '',
        sort: menu.sort,
        hidden: menu.hidden ?? false,
        keepAlive: menu.keepAlive ?? false,
        status: menu.status ?? 1,
        parentId: menuParentId,
        children
      })
    }
  }

  return result.sort((a, b) => a.sort - b.sort)
}

/**
 * 菜单 Controller
 * 处理菜单相关的 HTTP 请求
 */
class MenuController {
  /**
   * 获取菜单列表(树形结构)
   */
  @routeConfig({
    method: 'get',
    path: '/menu/list',
    summary: '获取菜单列表(树形)',
    tags: ['菜单管理'],
    description: '分页获取菜单列表,返回树形结构',
    request: {
      query: MenuListQuery
    }
  })
  @middlewares([jwtMust, permissionMust('menu:list')])
  async getMenuList(ctx: Context) {
    try {
      const { size, current, page, name, status } = (ctx.parsed?.query || ctx.query) as {
        size: number
        current: number
        page?: number
        name?: string
        status?: number
      }
      const cur = Number(page) > 0 ? Number(page) : Number(current)

      const criteria: { name?: string; status?: number } = {}
      if (name) criteria.name = name
      if (status !== undefined) criteria.status = Number(status)

      const result = await menuRepository.findByCriteria(criteria, cur, Number(size))

      // 返回树形结构（records 为树形，分页元信息对齐 records/total/current/size/pages）
      ctx.body = successResponse({
        records: buildMenuTree(result.records),
        total: result.total,
        current: result.current,
        size: result.size,
        pages: Math.ceil(result.total / result.size)
      })
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: formatted.message, data: null })
    }
  }

  /**
   * 获取菜单详情
   */
  @routeConfig({
    method: 'get',
    path: '/menu/detail/:id',
    summary: '获取菜单详情',
    tags: ['菜单管理'],
    description: '根据ID获取菜单详情'
  })
  @middlewares([jwtMust, permissionMust('menu:list')])
  async getMenuDetail(ctx: Context) {
    try {
      const { id } = ctx.params
      const menu = await menuRepository.findById(id)
      if (!menu) {
        ctx.body = errorResponse('菜单不存在', ResponseCode.NOT_FOUND)
        return
      }
      ctx.body = successResponse(menu)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }

  /**
   * 创建菜单
   */
  @routeConfig({
    method: 'post',
    path: '/menu/create',
    summary: '创建菜单',
    tags: ['菜单管理'],
    description: '创建新菜单'
  })
  @middlewares([jwtMust, permissionMust('menu:create')])
  @body(CreateMenuReq)
  async createMenu(ctx: Context) {
    try {
      const data = ctx.request.body as {
        name: string
        path?: string
        component?: string
        icon?: string
        permission?: string
        parentId?: string | null
        sort?: number
        hidden?: boolean
        keepAlive?: boolean
        status?: number
      }

      const menu = await permissionService.createMenu({
        name: data.name,
        path: data.path || '',
        component: data.component || '',
        icon: data.icon || '',
        permission: data.permission || '',
        parentId: data.parentId || undefined,
        sort: data.sort ?? 0,
        hidden: data.hidden ?? false,
        keepAlive: data.keepAlive ?? false,
        status: data.status ?? 1
      })
      ctx.body = successResponse(menu, '创建菜单成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  /**
   * 更新菜单
   */
  @routeConfig({
    method: 'put',
    path: '/menu/update/:id',
    summary: '更新菜单',
    tags: ['菜单管理'],
    description: '更新菜单信息'
  })
  @middlewares([jwtMust, permissionMust('menu:update')])
  @body(UpdateMenuReq)
  async updateMenu(ctx: Context) {
    try {
      const { id } = ctx.params
      const data = ctx.request.body as {
        name?: string
        path?: string | null
        component?: string | null
        icon?: string | null
        permission?: string | null
        parentId?: string | null
        sort?: number
        hidden?: boolean
        keepAlive?: boolean
        status?: number
      }

      // 检查菜单是否存在
      const existing = await menuRepository.findById(id)
      if (!existing) {
        ctx.body = errorResponse('菜单不存在', ResponseCode.NOT_FOUND)
        return
      }

      // 构造更新数据(只更新显式提供的字段)
      const updateData: any = {}
      if (data.name !== undefined) updateData.name = data.name
      if (data.path !== undefined) updateData.path = data.path || ''
      if (data.component !== undefined) updateData.component = data.component || ''
      if (data.icon !== undefined) updateData.icon = data.icon || ''
      if (data.permission !== undefined) updateData.permission = data.permission || ''
      if (data.parentId !== undefined) updateData.parentId = data.parentId || null
      if (data.sort !== undefined) updateData.sort = data.sort
      if (data.hidden !== undefined) updateData.hidden = data.hidden
      if (data.keepAlive !== undefined) updateData.keepAlive = data.keepAlive
      if (data.status !== undefined) updateData.status = data.status

      const affected = await menuRepository.update(id, updateData)
      const updated = await menuRepository.findById(id)
      ctx.body = successResponse({ affected, menu: updated }, '更新菜单成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  /**
   * 删除菜单
   */
  @routeConfig({
    method: 'delete',
    path: '/menu/delete/:id',
    summary: '删除菜单',
    tags: ['菜单管理'],
    description: '删除菜单(软删除)'
  })
  @middlewares([jwtMust, permissionMust('menu:delete')])
  async deleteMenu(ctx: Context) {
    try {
      const { id } = ctx.params
      const existing = await menuRepository.findById(id)
      if (!existing) {
        ctx.body = errorResponse('菜单不存在', ResponseCode.NOT_FOUND)
        return
      }
      const affected = await menuRepository.deleteById(id)
      ctx.body = successResponse({ success: affected > 0 }, '删除菜单成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.BAD_REQUEST)
    }
  }

  /**
   * 获取所有启用菜单(扁平,给前端选择器用)
   */
  @routeConfig({
    method: 'get',
    path: '/menu/all',
    summary: '获取所有启用菜单',
    tags: ['菜单管理'],
    description: '获取所有启用中的菜单(扁平)'
  })
  @middlewares([jwtMust, permissionMust('menu:list')])
  async getAllMenus(ctx: Context) {
    try {
      const menus = await menuRepository.findAllActive()
      ctx.body = successResponse(menus)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, ResponseCode.INTERNAL_ERROR)
    }
  }
}

export { MenuController }
