/**
 * RBAC 权限系统基础数据初始化
 * 创建默认角色、权限和菜单
 *
 * 幂等保证:
 * - 角色:基于 name 唯一 findOrCreate
 * - 权限:基于 name 唯一 findOrCreate
 * - 角色权限关联:基于 (role_id, permission_id) 唯一 findOrCreate
 * - 菜单:基于 name 唯一 findOrCreate
 */

import { Op } from 'sequelize'
import sequelize from '../../backend/apps/crossPlatformBackend/src/config/db'
import Role from '../../backend/apps/crossPlatformBackend/src/schema/role'
import Permission from '../../backend/apps/crossPlatformBackend/src/schema/permission'
import Menu from '../../backend/apps/crossPlatformBackend/src/schema/menu'
import RolePermission from '../../backend/apps/crossPlatformBackend/src/schema/rolePermission'
import { info, error } from '../../backend/apps/crossPlatformBackend/src/config/log4j'

/**
 * 权限码清单(共 40+ 个 unique 权限码 + 1 个通配符)
 *
 * 结构:每个权限码声明 name、displayName、type(资源/动作)、resource、action、sort
 * - type: 'menu' | 'button' | 'api' | 'data'
 * - resource: 资源标识
 * - action: view/create/update/delete/permission
 */
const PERMISSION_DEFINITIONS: Array<{
  name: string
  displayName: string
  type: 'menu' | 'button' | 'api' | 'data'
  resource: string
  action: 'view' | 'create' | 'update' | 'delete' | 'permission' | 'query'
  sort: number
}> = [
  // ========== 11 个原有(保留) ==========
  // 仪表盘
  { name: 'menu:dashboard', displayName: '仪表盘', type: 'menu', resource: 'dashboard', action: 'view', sort: 1 },

  // 用户管理
  { name: 'menu:user', displayName: '用户管理', type: 'menu', resource: 'user', action: 'view', sort: 2 },
  { name: 'user:create', displayName: '创建用户', type: 'button', resource: 'user', action: 'create', sort: 1 },
  { name: 'user:update', displayName: '更新用户', type: 'button', resource: 'user', action: 'update', sort: 2 },
  { name: 'user:delete', displayName: '删除用户', type: 'button', resource: 'user', action: 'delete', sort: 3 },

  // 角色管理
  { name: 'menu:role', displayName: '角色管理', type: 'menu', resource: 'role', action: 'view', sort: 3 },
  { name: 'role:create', displayName: '创建角色', type: 'button', resource: 'role', action: 'create', sort: 1 },
  { name: 'role:update', displayName: '更新角色', type: 'button', resource: 'role', action: 'update', sort: 2 },
  { name: 'role:delete', displayName: '删除角色', type: 'button', resource: 'role', action: 'delete', sort: 3 },

  // 权限管理
  { name: 'menu:permission', displayName: '权限管理', type: 'menu', resource: 'permission', action: 'view', sort: 4 },

  // 菜单管理
  { name: 'menu:menu', displayName: '菜单管理', type: 'menu', resource: 'menu', action: 'view', sort: 5 },
  { name: 'menu:list', displayName: '菜单列表', type: 'menu', resource: 'menu', action: 'view', sort: 5.1 },

  // 设置相关
  { name: 'seeting:list', displayName: '设置列表', type: 'menu', resource: 'seeting', action: 'view', sort: 5.2 },
  { name: 'account:list', displayName: '账号列表', type: 'menu', resource: 'account', action: 'view', sort: 5.3 },

  // ========== 30+ 新增补全 ==========
  // 用户相关(路由用)
  { name: 'user:list', displayName: '用户列表', type: 'menu', resource: 'user', action: 'view', sort: 6 },
  { name: 'user:assign-role', displayName: '分配用户角色', type: 'button', resource: 'user', action: 'permission', sort: 7 },

  // 角色相关(路由用 + 分配权限)
  { name: 'role:list', displayName: '角色列表', type: 'menu', resource: 'role', action: 'view', sort: 8 },
  { name: 'role:permission', displayName: '分配角色权限', type: 'button', resource: 'role', action: 'permission', sort: 9 },

  // 权限管理(CRUD)
  { name: 'permission:list', displayName: '权限列表', type: 'menu', resource: 'permission', action: 'view', sort: 10 },
  { name: 'permission:create', displayName: '创建权限', type: 'button', resource: 'permission', action: 'create', sort: 11 },
  { name: 'permission:update', displayName: '更新权限', type: 'button', resource: 'permission', action: 'update', sort: 12 },
  { name: 'permission:delete', displayName: '删除权限', type: 'button', resource: 'permission', action: 'delete', sort: 13 },

  // 菜单管理(CRUD)
  { name: 'menu:create', displayName: '创建菜单', type: 'button', resource: 'menu', action: 'create', sort: 14 },
  { name: 'menu:update', displayName: '更新菜单', type: 'button', resource: 'menu', action: 'update', sort: 15 },
  { name: 'menu:delete', displayName: '删除菜单', type: 'button', resource: 'menu', action: 'delete', sort: 16 },

  // 数据权限(data-permission)
  { name: 'data-permission:view', displayName: '查看数据权限', type: 'button', resource: 'data-permission', action: 'view', sort: 17 },
  { name: 'data-permission:create', displayName: '创建数据权限', type: 'button', resource: 'data-permission', action: 'create', sort: 18 },
  { name: 'data-permission:update', displayName: '更新数据权限', type: 'button', resource: 'data-permission', action: 'update', sort: 19 },
  { name: 'data-permission:delete', displayName: '删除数据权限', type: 'button', resource: 'data-permission', action: 'delete', sort: 20 },

  // 简历管理
  { name: 'resume:list', displayName: '简历列表', type: 'menu', resource: 'resume', action: 'view', sort: 21 },
  { name: 'resume:create', displayName: '创建简历', type: 'button', resource: 'resume', action: 'create', sort: 22 },
  { name: 'resume:update', displayName: '更新简历', type: 'button', resource: 'resume', action: 'update', sort: 23 },
  { name: 'resume:delete', displayName: '删除简历', type: 'button', resource: 'resume', action: 'delete', sort: 24 },

  // 装修管理
  { name: 'decorate:list', displayName: '装修列表', type: 'menu', resource: 'decorate', action: 'view', sort: 29 },
  { name: 'decorate:create', displayName: '创建装修', type: 'button', resource: 'decorate', action: 'create', sort: 30 },
  { name: 'decorate:update', displayName: '更新装修', type: 'button', resource: 'decorate', action: 'update', sort: 31 },
  { name: 'decorate:delete', displayName: '删除装修', type: 'button', resource: 'decorate', action: 'delete', sort: 32 },

  // 系统页面
  { name: 'system-page:list', displayName: '系统页面列表', type: 'menu', resource: 'system-page', action: 'view', sort: 33 },
  { name: 'system-page:create', displayName: '创建系统页面', type: 'button', resource: 'system-page', action: 'create', sort: 34 },
  { name: 'system-page:update', displayName: '更新系统页面', type: 'button', resource: 'system-page', action: 'update', sort: 35 },
  { name: 'system-page:delete', displayName: '删除系统页面', type: 'button', resource: 'system-page', action: 'delete', sort: 36 },

  // 工具/上传/趋势/天气
  { name: 'weather:query', displayName: '天气查询', type: 'api', resource: 'weather', action: 'query', sort: 37 },
  { name: 'tool:list', displayName: '工具列表', type: 'menu', resource: 'tool', action: 'view', sort: 38 },
  { name: 'upload:create', displayName: '上传文件', type: 'api', resource: 'upload', action: 'create', sort: 39 },
  { name: 'upload:delete', displayName: '删除文件', type: 'api', resource: 'upload', action: 'delete', sort: 40 },
  { name: 'trend:list', displayName: '趋势分析', type: 'menu', resource: 'trend', action: 'view', sort: 41 },

  // 资源分享模块
  { name: 'share:manage', displayName: '分享管理', type: 'menu', resource: 'share', action: 'permission', sort: 50 },
  { name: 'share:create', displayName: '发布分享', type: 'button', resource: 'share', action: 'create', sort: 51 },

  // 定时任务模块
  { name: 'cron:manage', displayName: '定时任务管理', type: 'menu', resource: 'cron', action: 'permission', sort: 52 }
]

/**
 * 角色配置
 */
const ROLE_DEFINITIONS = [
  {
    name: 'admin',
    displayName: '管理员',
    description: '系统管理员,拥有所有权限',
    status: 1,
    isDefault: false,
    dataScope: 1
  },
  {
    name: 'user',
    displayName: '普通用户',
    description: '普通用户,拥有基础权限',
    status: 1,
    isDefault: true,
    dataScope: 2
  },
  {
    name: 'guest',
    displayName: '访客',
    description: '访客,仅查看权限',
    status: 1,
    isDefault: false,
    dataScope: 3
  }
]

/**
 * 菜单配置
 */
const MENU_DEFINITIONS = [
  { name: '仪表盘', path: '/dashboard', component: 'Dashboard', icon: 'DashboardOutlined', permission: 'menu:dashboard', sort: 1, parentId: null },
  { name: '简历', path: '/resume', component: 'Resume', icon: 'FileTextOutlined', permission: 'resume:list', sort: 2, parentId: null },
  { name: '设置', path: '/seeting', component: 'Seeting', icon: 'SettingOutlined', permission: 'seeting:list', sort: 3, parentId: null, hidden: true },
  { name: '账号配置', path: '/seeting/account', component: 'Account', icon: '', permission: 'account:list', sort: 1, parentId: 'seeting' },
  { name: '权限管理', path: '/permission', component: 'Permission', icon: 'SafetyOutlined', permission: 'permission:list', sort: 4, parentId: null },
  { name: '账号管理', path: '/permission/account', component: 'Account', icon: '', permission: 'permission:list', sort: 1, parentId: 'permission' },
  { name: '角色管理', path: '/permission/role', component: 'Role', icon: '', permission: 'role:list', sort: 2, parentId: 'permission' },
  { name: '权限列表', path: '/permission/permission', component: 'PermissionList', icon: '', permission: 'permission:list', sort: 3, parentId: 'permission' },
  { name: '菜单管理', path: '/permission/menu', component: 'Menu', icon: '', permission: 'menu:list', sort: 4, parentId: 'permission' },
  { name: '用户分配', path: '/permission/user-role', component: 'UserRole', icon: '', permission: 'user:assign-role', sort: 5, parentId: 'permission' },
  { name: '装修', path: '/decoration', component: 'Decoration', icon: 'SkinOutlined', permission: 'decorate:list', sort: 5, parentId: null },
  { name: '资源分享', path: '/admin/share/list', component: 'AdminShareList', icon: 'Share', permission: 'share:manage', sort: 6, parentId: null }
]

async function seedPermissionData() {
  const transaction = await sequelize.transaction()

  try {
    info('开始初始化权限系统基础数据...')

    // ========== 1. 创建默认角色(幂等:findOrCreate by name) ==========
    const roleInstances: Record<string, Role> = {}
    for (const roleDef of ROLE_DEFINITIONS) {
      const [role, created] = await Role.findOrCreate({
        where: { name: roleDef.name },
        defaults: roleDef as any,
        transaction
      })
      roleInstances[roleDef.name] = role
      if (created) {
        info(`✅ 角色 [${roleDef.name}] 创建成功`)
      } else {
        info(`⏭  角色 [${roleDef.name}] 已存在,跳过`)
      }
    }

    // ========== 2. 创建权限(幂等:findOrCreate by name) ==========
    const permissionInstances: Record<string, Permission> = {}
    for (const permDef of PERMISSION_DEFINITIONS) {
      const [permission, created] = await Permission.findOrCreate({
        where: { name: permDef.name },
        defaults: {
          name: permDef.name,
          displayName: permDef.displayName,
          type: permDef.type,
          resource: permDef.resource,
          action: permDef.action,
          sort: permDef.sort,
          status: 1
        } as any,
        transaction
      })
      permissionInstances[permDef.name] = permission
      if (created) {
        info(`✅ 权限 [${permDef.name}] 创建成功`)
      }
    }
    info(`✅ 共 ${Object.keys(permissionInstances).length} 个权限码就绪`)

    // ========== 3. 为 admin 角色分配所有权限(幂等) ==========
    for (const permName of Object.keys(permissionInstances)) {
      const permission = permissionInstances[permName]
      const adminRole = roleInstances['admin']
      await RolePermission.findOrCreate({
        where: {
          roleId: adminRole.id,
          permissionId: permission.id
        },
        defaults: {
          roleId: adminRole.id,
          permissionId: permission.id
        } as any,
        transaction
      })
    }
    info('✅ admin 角色权限关联完成')

    // ========== 4. 为 user 角色分配基础权限(幂等) ==========
    const userPermNames = [
      'menu:dashboard',
      'menu:user',
      'user:list',
      'user:create',
      'user:update',
      'user:delete',
      'user:assign-role',
      'role:list',
      'resume:list',
      'tool:list',
      'trend:list',
      'weather:query',
      'decorate:list',
      'system-page:list'
    ]
    const userRole = roleInstances['user']
    for (const permName of userPermNames) {
      const permission = permissionInstances[permName]
      if (!permission) continue
      await RolePermission.findOrCreate({
        where: {
          roleId: userRole.id,
          permissionId: permission.id
        },
        defaults: {
          roleId: userRole.id,
          permissionId: permission.id
        } as any,
        transaction
      })
    }
    info('✅ user 角色权限关联完成')

    // ========== 5. 为 guest 角色分配只读权限(幂等) ==========
    const guestPermNames = ['menu:dashboard', 'menu:user', 'user:list', 'role:list', 'resume:list', 'tool:list', 'trend:list', 'weather:query', 'decorate:list', 'system-page:list']
    const guestRole = roleInstances['guest']
    for (const permName of guestPermNames) {
      const permission = permissionInstances[permName]
      if (!permission) continue
      await RolePermission.findOrCreate({
        where: {
          roleId: guestRole.id,
          permissionId: permission.id
        },
        defaults: {
          roleId: guestRole.id,
          permissionId: permission.id
        } as any,
        transaction
      })
    }
    info('✅ guest 角色权限关联完成')

    // ========== 6. 创建菜单(幂等:findOrCreate by name，存在则更新路径) ==========
    for (const menuDef of MENU_DEFINITIONS) {
      const [menu, created] = await Menu.findOrCreate({
        where: { name: menuDef.name },
        defaults: {
          name: menuDef.name,
          path: menuDef.path,
          component: menuDef.component,
          icon: menuDef.icon,
          permission: menuDef.permission,
          parentId: menuDef.parentId,
          sort: menuDef.sort,
          hidden: (menuDef as any).hidden || false,
          status: 1
        } as any,
        transaction
      })
      // 如果菜单已存在但路径不同，更新路径
      if (!created && menu.path !== menuDef.path) {
        await menu.update({ path: menuDef.path }, { transaction })
        info(`🔄 菜单 [${menuDef.name}] 路径已更新: ${menu.path} → ${menuDef.path}`)
      }
    }
    info('✅ 菜单数据创建/确认完成')

    await transaction.commit()
    info(`🎉 权限系统基础数据初始化完成!`)
    info(`   - 角色: ${ROLE_DEFINITIONS.length} 个`)
    info(`   - 权限码: ${PERMISSION_DEFINITIONS.length} 个 + 1 个通配符 (admin)`)
    info(`   - 菜单: ${MENU_DEFINITIONS.length} 个`)
    if (require.main === module) {
      process.exit(0)
    }
  } catch (err) {
    await transaction.rollback()
    error('初始化权限系统基础数据失败:', err)
    if (require.main === module) {
      process.exit(1)
    }
    throw err
  }
}

export { seedPermissionData }

if (require.main === module) {
  seedPermissionData()
}
