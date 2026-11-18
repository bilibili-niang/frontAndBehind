/**
 * PermissionService（RoleService）单元测试（方案 §5 svc 矩阵：角色判定 getUserRoleNames / 权限校验逻辑）
 *
 * 覆盖：
 *   ① getUserRoleNames：无绑定 → []；status!=1 的角色被过滤
 *   ② hasRole 命中 / 未命中
 *   ③ createRole：重名拒绝 + 默认值组装（status/isDefault/dataScope/description 兜底）
 *   ④ updateRole：仅拷贝显式传入字段，update 后回查 findById
 *   ⑤ deleteRole：先解绑用户绑定，按删除行数返回布尔
 *   ⑥ assignRolesToUser：diff 增量——无变动零写入、只增只删差集、空列表删全部存量
 *   ⑦ getUserRoles 空绑定早返回 / getRoleList 参数透传
 * 手法：userRoleRepository / roleRepository 单例方法就地补丁；零真实外呼、零写库。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/PermissionService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { roleService } from '../../../../apps/crossPlatformBackend/src/service/PermissionService'
import { roleRepository } from '../../../../apps/crossPlatformBackend/src/repository/RoleRepository'
import { userRoleRepository } from '../../../../apps/crossPlatformBackend/src/repository/UserRoleRepository'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

function patcher() {
  const fns: Array<() => void> = []
  return {
    add(obj: any, key: string, fake: unknown) {
      fns.push(patch(obj, key, fake))
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

test('① getUserRoleNames：无绑定返回空数组', async () => {
  const p = patcher()
  p.add(userRoleRepository, 'findByUserId', async () => [])
  try {
    assert.deepEqual(await roleService.getUserRoleNames('u-none'), [])
  } finally {
    p.restore()
  }
})

test('② getUserRoleNames：仅返回 status=1 的角色名（禁用角色过滤）', async () => {
  const p = patcher()
  const idArgs: string[][] = []
  p.add(userRoleRepository, 'findByUserId', async () => [
    { userId: 'u1', roleId: 'r1' },
    { userId: 'u1', roleId: 'r2' },
    { userId: 'u1', roleId: 'r3' }
  ])
  p.add(roleRepository, 'findByIds', async (ids: string[]) => {
    idArgs.push(ids)
    return [
      { id: 'r1', name: 'admin', status: 1 },
      { id: 'r2', name: 'disabled-role', status: 0 },
      { id: 'r3', name: 'viewer', status: 1 }
    ]
  })
  try {
    assert.deepEqual(await roleService.getUserRoleNames('u1'), ['admin', 'viewer'])
    assert.deepEqual(idArgs, [['r1', 'r2', 'r3']], '绑定行的 roleId 原样传入 findByIds')
  } finally {
    p.restore()
  }
})

test('③ hasRole 命中与未命中', async () => {
  const p = patcher()
  p.add(userRoleRepository, 'findByUserId', async () => [{ roleId: 'r1' }])
  p.add(roleRepository, 'findByIds', async () => [{ id: 'r1', name: 'admin', status: 1 }])
  try {
    assert.equal(await roleService.hasRole('u1', 'admin'), true)
    assert.equal(await roleService.hasRole('u1', 'viewer'), false)
  } finally {
    p.restore()
  }
})

test('④ createRole：重名拒绝；未传字段按默认值组装', async () => {
  const p = patcher()
  const created: any[] = []
  p.add(roleRepository, 'findByName', async (name: string) => (name === 'dup' ? { id: 'r0', name } : null))
  p.add(roleRepository, 'create', async (data: any) => {
    created.push(data)
    return { id: 'r9', ...data }
  })
  try {
    await assert.rejects(() => roleService.createRole({ name: 'dup', displayName: '重复' }), /角色 dup 已存在/)
    await roleService.createRole({ name: 'fresh', displayName: '新角色' })
    assert.deepEqual(created[0], {
      name: 'fresh',
      displayName: '新角色',
      description: '',
      status: 1,
      isDefault: false,
      dataScope: 1
    })
  } finally {
    p.restore()
  }
})

test('⑤ updateRole：仅显式传入字段进入 updateData，更新后回查', async () => {
  const p = patcher()
  const updated: any[] = []
  const findArgs: string[] = []
  p.add(roleRepository, 'update', async (id: string, data: any) => {
    updated.push({ id, data })
    return 1
  })
  p.add(roleRepository, 'findById', async (id: string) => {
    findArgs.push(id)
    return { id, name: 'fresh', displayName: '已更新' }
  })
  try {
    const role = await roleService.updateRole('r1', { displayName: '已更新', status: 0 })
    assert.deepEqual(updated, [{ id: 'r1', data: { displayName: '已更新', status: 0 } }])
    assert.deepEqual(findArgs, ['r1'])
    assert.equal((role as any).displayName, '已更新')
  } finally {
    p.restore()
  }
})

test('⑥ deleteRole：先解除用户绑定，删除行数决定布尔结果', async () => {
  const p = patcher()
  const order: string[] = []
  p.add(userRoleRepository, 'deleteByRoleId', async (roleId: string) => {
    order.push(`unbind:${roleId}`)
    return 3
  })
  p.add(roleRepository, 'deleteById', async (id: string) => {
    order.push(`delete:${id}`)
    return id === 'r-hit' ? 1 : 0
  })
  try {
    assert.equal(await roleService.deleteRole('r-hit'), true)
    assert.equal(await roleService.deleteRole('r-miss'), false)
    assert.deepEqual(order, ['unbind:r-hit', 'delete:r-hit', 'unbind:r-miss', 'delete:r-miss'])
  } finally {
    p.restore()
  }
})

test('⑦ assignRolesToUser：diff 增量——无变动零写入、只增只删差集、空列表删全部存量', async () => {
  const p = patcher()
  const calls: string[] = []
  // 现有绑定（diff 语义需要先读差集）：u1=[r1,r2] / u2=[r1] / u3=[r1,r2]（u3 目标相同 → 零写入）
  const existingMap: Record<string, string[]> = { u1: ['r1', 'r2'], u2: ['r1'], u3: ['r1', 'r2'] }
  p.add(userRoleRepository, 'findByUserId', async (userId: string) =>
    (existingMap[userId] || []).map(roleId => ({ userId, roleId }))
  )
  p.add(userRoleRepository, 'deleteByUserAndRoleIds', async (userId: string, roleIds: string[]) => {
    calls.push(`del:${userId}:${roleIds.join(',')}`)
    return roleIds.length
  })
  p.add(userRoleRepository, 'batchCreate', async (userId: string, roleIds: string[]) => {
    calls.push(`batch:${userId}:${roleIds.join(',')}`)
    return []
  })
  // 回归绊线：diff 化后不得再走「先全删后重建」
  p.add(userRoleRepository, 'deleteByUserId', async (userId: string) => {
    calls.push(`delAll:${userId}`)
    return 1
  })
  try {
    await roleService.assignRolesToUser('u1', [])
    assert.deepEqual(calls, ['del:u1:r1,r2'], '空列表应删除全部存量且不触发 batchCreate')
    await roleService.assignRolesToUser('u2', ['r1', 'r2'])
    assert.deepEqual(calls, ['del:u1:r1,r2', 'batch:u2:r2'], '非空应只写差集（不先删后插）')
    calls.length = 0
    await roleService.assignRolesToUser('u3', ['r1', 'r2'])
    assert.deepEqual(calls, [], '无变动不得有任何写入')
  } finally {
    p.restore()
  }
})

test('⑧ getUserRoles 空绑定早返回；getRoleList 参数透传', async () => {
  const p = patcher()
  let findByIdsCalled = 0
  const listArgs: any[] = []
  p.add(userRoleRepository, 'findByUserId', async (userId: string) =>
    userId === 'u-empty' ? [] : [{ roleId: 'r1' }])
  p.add(roleRepository, 'findByIds', async () => {
    findByIdsCalled++
    return [{ id: 'r1', name: 'admin' }]
  })
  p.add(roleRepository, 'findByCriteria', async (...args: any[]) => {
    listArgs.push(args)
    return { records: [], total: 0, current: args[1], size: args[2], pages: 0 }
  })
  try {
    assert.deepEqual(await roleService.getUserRoles('u-empty'), [])
    assert.equal(findByIdsCalled, 0, '无绑定时不应触发角色查询')
    assert.equal((await roleService.getUserRoles('u1')).length, 1)
    await roleService.getRoleList({ name: 'ad', status: 1 }, 2, 20)
    assert.deepEqual(listArgs, [[{ name: 'ad', status: 1 }, 2, 20]])
  } finally {
    p.restore()
  }
})
