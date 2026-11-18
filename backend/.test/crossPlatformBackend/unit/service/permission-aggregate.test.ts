/**
 * PermissionService 权限聚合单测（权限体系重建 2026-11-18，需求文档 §5.3 + 验收标准）
 *
 * 覆盖：
 * ① isSuperAdmin：绑定启用 admin → true；admin 被禁用 → false；无绑定 → false；
 * ② getUserPermissionCodes 并集：多角色权限取并集、禁用角色/禁用权限点被过滤；
 * ③ 缓存：TTL 内二次调用不触库；clearPermissionCache() 后重查；
 * ④ assignPermissionsToRole 依赖补齐：授权 action 自动补同域 page（防悬空授权，验收 4）；
 * ⑤ getPermissionTree：module → type 分组、action 同码 api → apiBound=true、只含启用权限点；
 * ⑥ syncFrontendManifest：pages/sections/actions → type 1/2/3，module 取码冒号前缀。
 *
 * 手法：repository 单例方法 + sequelize.transaction 就地补丁（仅测试进程内存活），零真实外呼。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/permission-aggregate.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'

import { roleService } from '../../../../apps/crossPlatformBackend/src/service/PermissionService'
import { userRoleRepository } from '../../../../apps/crossPlatformBackend/src/repository/UserRoleRepository'
import { roleRepository } from '../../../../apps/crossPlatformBackend/src/repository/RoleRepository'
import { permissionRepository } from '../../../../apps/crossPlatformBackend/src/repository/PermissionRepository'
import { rolePermissionRepository } from '../../../../apps/crossPlatformBackend/src/repository/RolePermissionRepository'
import sequelize from '../../../../apps/crossPlatformBackend/src/config/db'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => {
  const dbHosts = process.env.DATABASE_HOST ? [process.env.DATABASE_HOST] : []
  patchNetworkGuard({ allowLocal: true, allowHosts: dbHosts })
})
after(() => restoreNetworkGuard())

after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

function patcher() {
  const fns: Array<() => void> = []
  return {
    add(obj: any, key: string, fake: unknown) {
      const original = obj[key]
      obj[key] = fake
      fns.push(() => {
        obj[key] = original
      })
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

/** 组装最小可用的权限点行 */
const perm = (over: Partial<Record<string, unknown>> = {}) => ({
  id: 'p1',
  code: 'user:list',
  name: 'user:list',
  type: 1,
  module: 'user',
  source: 1,
  status: 1,
  sortOrder: 0,
  remark: null,
  ...over
})

test('① isSuperAdmin：启用 admin 角色 → true；禁用/无绑定 → false', async () => {
  const p = patcher()
  try {
    p.add(userRoleRepository, 'findByUserId', async () => [{ userId: 'u1', roleId: 'r1' }])
    p.add(roleRepository, 'findByIds', async () => [{ id: 'r1', name: 'admin', status: 1 }])
    assert.equal(await roleService.isSuperAdmin('u1'), true)

    p.add(roleRepository, 'findByIds', async () => [{ id: 'r1', name: 'admin', status: 0 }])
    assert.equal(await roleService.isSuperAdmin('u1'), false, '禁用的 admin 不短路')

    p.add(userRoleRepository, 'findByUserId', async () => [])
    assert.equal(await roleService.isSuperAdmin('u-none'), false)
  } finally {
    p.restore()
  }
})

test('② getUserPermissionCodes：多角色并集 + 禁用角色/禁用权限点过滤', async () => {
  const p = patcher()
  try {
    roleService.clearPermissionCache()
    p.add(userRoleRepository, 'findByUserId', async () => [
      { userId: 'u1', roleId: 'r1' },
      { userId: 'u1', roleId: 'r2' },
      { userId: 'u1', roleId: 'r3' }
    ])
    // r1 启用、r2 禁用（其授权应被过滤）、r3 启用
    p.add(roleRepository, 'findByIds', async () => [
      { id: 'r1', name: 'ops', status: 1 },
      { id: 'r2', name: 'banned', status: 0 },
      { id: 'r3', name: 'viewer', status: 1 }
    ])
    p.add(rolePermissionRepository, 'findPermissionIdsByRoleIds', async (ids: string[]) => {
      assert.deepEqual([...ids].sort(), ['r1', 'r3'], '禁用角色不应进入并集查询')
      return ['pa', 'pb', 'pc']
    })
    p.add(permissionRepository, 'findByIds', async () => [
      perm({ id: 'pa', code: 'user:list' }),
      perm({ id: 'pb', code: 'share:view' }),
      perm({ id: 'pc', code: 'dead:code', status: 0 }) // 停用权限点过滤
    ])

    const codes = await roleService.getUserPermissionCodes('u1')
    assert.deepEqual(codes.sort(), ['share:view', 'user:list'])
  } finally {
    p.restore()
    roleService.clearPermissionCache()
  }
})

test('③ 缓存：TTL 内二次调用不触库；clearPermissionCache 后重查', async () => {
  const p = patcher()
  let queries = 0
  try {
    roleService.clearPermissionCache()
    p.add(userRoleRepository, 'findByUserId', async () => {
      queries++
      return [{ userId: 'u1', roleId: 'r1' }]
    })
    p.add(roleRepository, 'findByIds', async () => [{ id: 'r1', name: 'ops', status: 1 }])
    p.add(rolePermissionRepository, 'findPermissionIdsByRoleIds', async () => ['pa'])
    p.add(permissionRepository, 'findByIds', async () => [perm({ id: 'pa', code: 'user:list' })])

    const first = await roleService.getUserPermissionCodes('u-cache')
    const second = await roleService.getUserPermissionCodes('u-cache')
    assert.deepEqual(first, second)
    assert.equal(queries, 1, 'TTL 内第二次调用应命中缓存不触库')

    roleService.clearPermissionCache()
    await roleService.getUserPermissionCodes('u-cache')
    assert.equal(queries, 2, '清缓存后应重新查库')
  } finally {
    p.restore()
    roleService.clearPermissionCache()
  }
})

test('④ assignPermissionsToRole：授权 action 自动补同域 page（防悬空授权）+ 事务替换', async () => {
  const p = patcher()
  const replaced: { roleId: string; ids: string[] } = { roleId: '', ids: [] }
  try {
    p.add(permissionRepository, 'findByIds', async (ids: string[]) => [
      perm({ id: ids[0], code: 'user:create', type: 3, module: 'user' })
    ])
    p.add(permissionRepository, 'findByModulesAndType', async (modules: string[], type: number) => {
      assert.deepEqual(modules, ['user'])
      assert.equal(type, 1, '依赖补齐查同域 page 码')
      return [perm({ id: 'page-user-list', code: 'user:list', type: 1 })]
    })
    p.add(rolePermissionRepository, 'replaceByRole', async (roleId: string, ids: string[]) => {
      replaced.roleId = roleId
      replaced.ids = ids
    })
    p.add(sequelize, 'transaction', async () => ({
      commit: async () => {},
      rollback: async () => {}
    }))

    await roleService.assignPermissionsToRole('role-1', ['perm-action-id'])
    assert.equal(replaced.roleId, 'role-1')
    assert.deepEqual(replaced.ids.sort(), ['page-user-list', 'perm-action-id'], 'action + 自动补齐的同域 page')
  } finally {
    p.restore()
  }
})

test('⑤ getPermissionTree：module→type 分组、同码 api 的 action 带 apiBound、只含启用点', async () => {
  const p = patcher()
  try {
    p.add(permissionRepository, 'findAllEnabled', async () => [
      perm({ id: '1', code: 'user:list', type: 1, module: 'user' }),
      perm({ id: '2', code: 'user:create', type: 3, module: 'user' }), // 与 api 同码 → apiBound
      perm({ id: '3', code: 'user:export', type: 3, module: 'user' }), // 无 api → 不 bound
      perm({ id: '4', code: 'user:create', type: 4, module: 'user', remark: 'POST /api/user/create' }),
      perm({ id: '5', code: 'share:view', type: 1, module: 'share' })
    ])

    const tree = await roleService.getPermissionTree()
    assert.equal(tree.length, 2, '两个 module 分组')
    assert.deepEqual(tree.map(m => m.module), ['share', 'user'], 'module 字母序')

    const userMod = tree.find(m => m.module === 'user')!
    assert.deepEqual(userMod.children.map(g => g.type), [1, 3, 4], 'type 顺序 page→action→api')
    const actionGroup = userMod.children.find(g => g.type === 3)!
    const createAction = actionGroup.children.find(l => l.code === 'user:create')!
    const exportAction = actionGroup.children.find(l => l.code === 'user:export')!
    assert.equal(createAction.apiBound, true, '与 api 同码的 action 应标注 apiBound')
    assert.equal(exportAction.apiBound, false, '纯展示 action 不标注')
  } finally {
    p.restore()
  }
})

test('⑥ syncFrontendManifest：pages/sections/actions → type 1/2/3，module 取码前缀', async () => {
  const p = patcher()
  const upserted: Array<{ code: string; type: number; module: string }> = []
  try {
    p.add(permissionRepository, 'upsertAuto', async (item: any) => {
      upserted.push({ code: item.code, type: item.type, module: item.module })
      return 'created' as const
    })

    const result = await roleService.syncFrontendManifest({
      pages: [{ path: '/user/list', code: 'user:list', title: '用户列表' }],
      sections: [{ code: 'user:stats-panel' }],
      actions: [{ code: 'share:export' }]
    })

    assert.deepEqual(result, { created: 3, updated: 0 })
    assert.deepEqual(upserted, [
      { code: 'user:list', type: 1, module: 'user' },
      { code: 'user:stats-panel', type: 2, module: 'user' },
      { code: 'share:export', type: 3, module: 'share' }
    ])
    assert.equal(upserted[0].code, 'user:list')
  } finally {
    p.restore()
    roleService.clearPermissionCache()
  }
})
