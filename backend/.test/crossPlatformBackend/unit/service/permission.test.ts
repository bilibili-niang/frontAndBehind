/**
 * PermissionService 单元测试
 *
 * 覆盖方法：
 * - getUserMenus（间接测试私有 buildMenuTree 递归构建）
 * - hasPermission / hasRole（基于 getUserPermissions）
 * - getUserPermissions（组装 roles + permissions + menus）
 *
 * Mock 策略：
 * 由于 tsconfig 是 CommonJS 模式，node:test 的 `mock.module()` 不支持顶层 await，
 * 且内网代理无 sinon 包。改为直接 stub Repository 单例的方法并用 restoreStubs 恢复。
 * 这是 CJS 环境下最稳的 mock 方案。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

// 必须先 import 所有被 stub 的模块，再在 afterEach 恢复
import { roleRepository } from '@/repository/RoleRepository'
import { permissionRepository } from '@/repository/PermissionRepository'
import { rolePermissionRepository } from '@/repository/RolePermissionRepository'
import { userRoleRepository } from '@/repository/UserRoleRepository'
import { menuRepository } from '@/repository/MenuRepository'
import { PermissionService } from '@/service/PermissionService'

// ============ Stub 工具（不依赖任何第三方库） ============

interface StubSnapshot {
  obj: any
  prop: string
  original: any
}

const stubSnapshots: StubSnapshot[] = []

/**
 * 替换对象的方法（异步函数），记录原方法以便恢复
 */
function stubMethod(obj: any, prop: string, fn: (...args: any[]) => any) {
  if (!stubSnapshots.find(s => s.obj === obj && s.prop === prop)) {
    stubSnapshots.push({ obj, prop, original: obj[prop] })
  }
  obj[prop] = fn
}

function restoreAllStubs() {
  for (const { obj, prop, original } of stubSnapshots) {
    obj[prop] = original
  }
  stubSnapshots.length = 0
}

// ============ Mock 数据构造器 ============

function makeRole(overrides: Partial<any> = {}) {
  return {
    id: 'r-1',
    name: 'admin',
    displayName: '管理员',
    description: 'desc',
    status: 1,
    isDefault: false,
    dataScope: 1,
    ...overrides,
  }
}

function makePermission(overrides: Partial<any> = {}) {
  return {
    id: 'p-1',
    name: 'user:list',
    displayName: '用户列表',
    type: 'menu',
    resource: 'user',
    action: 'list',
    parentId: '',
    sort: 0,
    status: 1,
    ...overrides,
  }
}

function makeMenu(overrides: Partial<any> = {}) {
  return {
    id: 'm-1',
    name: '系统管理',
    path: '/system',
    component: 'Layout',
    icon: 'setting',
    permission: 'system:view',
    parentId: null,
    sort: 1,
    hidden: false,
    keepAlive: false,
    status: 1,
    ...overrides,
  }
}

// ============ Tests ============

describe('PermissionService', () => {

  beforeEach(() => {
    // 每个 case 开始前清空记录
    stubSnapshots.length = 0
  })

  afterEach(() => {
    // 每个 case 结束后恢复所有 stub，避免污染其他测试
    restoreAllStubs()
  })

  // ---------- buildMenuTree（通过 getUserMenus 间接测试） ----------

  describe('getUserMenus / buildMenuTree', () => {

    it('空菜单列表返回空数组', async () => {
      stubMethod(menuRepository, 'findByPermissions', async () => [])
      const service = new PermissionService()
      const tree = await service.getUserMenus(['any:perm'])
      assert.deepEqual(tree, [])
    })

    it('单层菜单按 sort 排序', async () => {
      stubMethod(menuRepository, 'findByPermissions', async () => [
        makeMenu({ id: 'm-2', sort: 3 }),
        makeMenu({ id: 'm-1', sort: 1 }),
        makeMenu({ id: 'm-3', sort: 2 }),
      ])
      const service = new PermissionService()
      const tree = await service.getUserMenus(['any'])
      assert.equal(tree.length, 3)
      assert.equal(tree[0].id, 'm-1')
      assert.equal(tree[1].id, 'm-3')
      assert.equal(tree[2].id, 'm-2')
    })

    it('递归构建父子菜单树', async () => {
      // 顶层 2 个（parentId=null），子节点 3 个（其中 m-1 有 2 个子）
      const flatMenus = [
        makeMenu({ id: 'm-1', name: '系统管理', sort: 1 }),
        makeMenu({ id: 'm-2', name: '业务管理', sort: 2 }),
        makeMenu({ id: 'm-1-1', name: '用户管理', parentId: 'm-1', sort: 1 }),
        makeMenu({ id: 'm-1-2', name: '角色管理', parentId: 'm-1', sort: 2 }),
        makeMenu({ id: 'm-2-1', name: '订单管理', parentId: 'm-2', sort: 1 }),
      ]
      stubMethod(menuRepository, 'findByPermissions', async () => flatMenus)

      const service = new PermissionService()
      const tree = await service.getUserMenus(['any'])

      assert.equal(tree.length, 2, '应有 2 个顶层菜单')
      assert.equal(tree[0].id, 'm-1')
      assert.equal(tree[0].children.length, 2, 'm-1 应该有 2 个子菜单')
      assert.equal(tree[0].children[0].id, 'm-1-1')
      assert.equal(tree[0].children[1].id, 'm-1-2')
      assert.equal(tree[1].id, 'm-2')
      assert.equal(tree[1].children.length, 1)
      assert.equal(tree[1].children[0].id, 'm-2-1')
    })

    it('孤立菜单（parentId 指向不存在的 id）不进入树', async () => {
      const flatMenus = [
        makeMenu({ id: 'm-1', sort: 1 }),
        makeMenu({ id: 'm-orphan', name: '孤儿', parentId: 'm-not-exist', sort: 2 }),
      ]
      stubMethod(menuRepository, 'findByPermissions', async () => flatMenus)

      const service = new PermissionService()
      const tree = await service.getUserMenus(['any'])
      assert.equal(tree.length, 1)
      assert.equal(tree[0].id, 'm-1')
    })

    it('MenuTreeNode 字段映射正确', async () => {
      stubMethod(menuRepository, 'findByPermissions', async () => [
        makeMenu({
          id: 'm-x',
          name: '测试',
          path: '/test',
          component: 'TestComp',
          icon: 'icon-test',
          permission: 'test:view',
          sort: 5,
          hidden: true,
          keepAlive: true,
        }),
      ])

      const service = new PermissionService()
      const tree = await service.getUserMenus(['test:view'])
      assert.equal(tree.length, 1)
      const node = tree[0]
      assert.equal(node.id, 'm-x')
      assert.equal(node.name, '测试')
      assert.equal(node.path, '/test')
      assert.equal(node.component, 'TestComp')
      assert.equal(node.icon, 'icon-test')
      assert.equal(node.permission, 'test:view')
      assert.equal(node.sort, 5)
      assert.equal(node.hidden, true)
      assert.equal(node.keepAlive, true)
      assert.deepEqual(node.children, [])
    })
  })

  // ---------- getUserPermissions ----------

  describe('getUserPermissions', () => {

    it('组装 roles + permissions + menus', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
        { userId: 'u-1', roleId: 'r-2' },
      ])
      stubMethod(roleRepository, 'findByIds', async () => [
        makeRole({ id: 'r-1', name: 'admin' }),
        makeRole({ id: 'r-2', name: 'editor' }),
      ])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [
        { roleId: 'r-1', permissionId: 'p-1' },
        { roleId: 'r-1', permissionId: 'p-2' },
        { roleId: 'r-2', permissionId: 'p-2' }, // 重复
        { roleId: 'r-2', permissionId: 'p-3' },
      ])
      stubMethod(permissionRepository, 'findByIds', async () => [
        makePermission({ id: 'p-1', name: 'user:list' }),
        makePermission({ id: 'p-2', name: 'role:list' }),
        makePermission({ id: 'p-3', name: 'order:list' }),
      ])
      stubMethod(menuRepository, 'findByPermissions', async () => [
        makeMenu({ id: 'm-1', permission: 'user:list' }),
      ])

      const service = new PermissionService()
      const info = await service.getUserPermissions('u-1')

      assert.deepEqual(info.roles, ['admin', 'editor'])
      assert.deepEqual(
        info.permissions.sort(),
        ['user:list', 'role:list', 'order:list'].sort()
      )
      assert.equal(info.menus.length, 1)
      assert.equal(info.menus[0].id, 'm-1')
    })

    it('用户无任何角色时返回空数据，且不调用 roleRepository.findByIds', async () => {
      let findByIdsCalled = false
      stubMethod(userRoleRepository, 'findByUserId', async () => [])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [])
      stubMethod(permissionRepository, 'findByIds', async () => [])
      stubMethod(menuRepository, 'findByPermissions', async () => [])
      stubMethod(roleRepository, 'findByIds', async () => {
        findByIdsCalled = true
        return []
      })

      const service = new PermissionService()
      const info = await service.getUserPermissions('u-empty')

      assert.deepEqual(info.roles, [])
      assert.deepEqual(info.permissions, [])
      assert.deepEqual(info.menus, [])
      assert.equal(findByIdsCalled, false, '无角色时不应调用 roleRepository.findByIds')
    })

    it('permissionId 去重', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(roleRepository, 'findByIds', async () => [
        makeRole({ id: 'r-1', name: 'admin' }),
      ])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [
        { roleId: 'r-1', permissionId: 'p-1' },
        { roleId: 'r-1', permissionId: 'p-1' },
        { roleId: 'r-1', permissionId: 'p-1' },
      ])
      stubMethod(permissionRepository, 'findByIds', async () => [
        makePermission({ id: 'p-1', name: 'only-one' }),
      ])
      stubMethod(menuRepository, 'findByPermissions', async () => [])

      const service = new PermissionService()
      const info = await service.getUserPermissions('u-1')
      assert.deepEqual(info.permissions, ['only-one'])
    })
  })

  // ---------- hasPermission ----------

  describe('hasPermission', () => {

    it('用户拥有权限返回 true', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(roleRepository, 'findByIds', async () => [
        makeRole({ id: 'r-1', name: 'admin' }),
      ])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [
        { roleId: 'r-1', permissionId: 'p-1' },
      ])
      stubMethod(permissionRepository, 'findByIds', async () => [
        makePermission({ id: 'p-1', name: 'user:delete' }),
      ])
      stubMethod(menuRepository, 'findByPermissions', async () => [])

      const service = new PermissionService()
      const has = await service.hasPermission('u-1', 'user:delete')
      assert.equal(has, true)
    })

    it('用户没有该权限返回 false', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(roleRepository, 'findByIds', async () => [
        makeRole({ id: 'r-1', name: 'admin' }),
      ])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [
        { roleId: 'r-1', permissionId: 'p-1' },
      ])
      stubMethod(permissionRepository, 'findByIds', async () => [
        makePermission({ id: 'p-1', name: 'user:list' }),
      ])
      stubMethod(menuRepository, 'findByPermissions', async () => [])

      const service = new PermissionService()
      const has = await service.hasPermission('u-1', 'user:delete')
      assert.equal(has, false)
    })
  })

  // ---------- hasRole ----------

  describe('hasRole', () => {

    it('用户拥有角色返回 true', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(roleRepository, 'findByIds', async () => [
        makeRole({ id: 'r-1', name: 'admin' }),
      ])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [])
      stubMethod(permissionRepository, 'findByIds', async () => [])
      stubMethod(menuRepository, 'findByPermissions', async () => [])

      const service = new PermissionService()
      const has = await service.hasRole('u-1', 'admin')
      assert.equal(has, true)
    })

    it('用户没有该角色返回 false', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(roleRepository, 'findByIds', async () => [
        makeRole({ id: 'r-1', name: 'admin' }),
      ])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [])
      stubMethod(permissionRepository, 'findByIds', async () => [])
      stubMethod(menuRepository, 'findByPermissions', async () => [])

      const service = new PermissionService()
      const has = await service.hasRole('u-1', 'superadmin')
      assert.equal(has, false)
    })

    it('用户没有任何角色返回 false', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [])
      stubMethod(rolePermissionRepository, 'findByRoleIds', async () => [])
      stubMethod(permissionRepository, 'findByIds', async () => [])
      stubMethod(menuRepository, 'findByPermissions', async () => [])

      const service = new PermissionService()
      const has = await service.hasRole('u-empty', 'admin')
      assert.equal(has, false)
    })
  })
})
