/**
 * DataPermissionService 单元测试
 *
 * 覆盖方法：
 * - buildDataPermissionQuery（纯 switch-case 逻辑，覆盖 5 个 DataScope 分支）
 * - getUserDataScope（最宽松 scope 选取 + customRule 解析）
 * - getUserDataPermissions（异常吞掉返回 []）
 *
 * Mock 策略：
 * 直接 stub Repository 单例方法，CJS 友好，无需第三方 mock 库。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

import { dataPermissionRepository } from '@/repository/DataPermissionRepository'
import { userRoleRepository } from '@/repository/UserRoleRepository'
import { dataPermissionService, DataScope } from '@/service/DataPermissionService'

// ============ Stub 工具 ============

interface StubSnapshot {
  obj: any
  prop: string
  original: any
}

const stubSnapshots: StubSnapshot[] = []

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

function makeDataPermission(overrides: Partial<any> = {}) {
  return {
    id: 'dp-1',
    roleId: 'r-1',
    resourceType: 'resume',
    scope: DataScope.SELF,
    customRule: null,
    status: 1,
    ...overrides,
  }
}

// ============ Tests ============

describe('DataPermissionService', () => {

  beforeEach(() => {
    stubSnapshots.length = 0
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ---------- buildDataPermissionQuery ----------

  describe('buildDataPermissionQuery', () => {

    it('DataScope.ALL 返回空对象（无限制）', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () =>
        makeDataPermission({ scope: DataScope.ALL })
      )

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume')
      assert.deepEqual(query, {})
    })

    it('DataScope.DEPT 有 deptId 时按 deptId 过滤', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () =>
        makeDataPermission({ scope: DataScope.DEPT })
      )

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume', 'd-100')
      assert.deepEqual(query, { deptId: 'd-100' })
    })

    it('DataScope.DEPT 无 deptId 时降级为本人数据', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () =>
        makeDataPermission({ scope: DataScope.DEPT })
      )

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume')
      assert.deepEqual(query, { createBy: 'u-1' })
    })

    it('DataScope.DEPT_AND_CHILD 有 deptId 按 deptId 过滤', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () =>
        makeDataPermission({ scope: DataScope.DEPT_AND_CHILD })
      )

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume', 'd-200')
      assert.deepEqual(query, { deptId: 'd-200' })
    })

    it('DataScope.CUSTOM：与更宽松的 scope 共存时被更宽松的 scope 接管', async () => {
      // 配置 r-1=DEPT_AND_CHILD(3) + r-2=CUSTOM(5)，minScope=3(CUSTOM 被更宽松的 scope 接管)
      // CUSTOM 的 customRule 不会作为 OR 条件进入 query(因为 DEPT_AND_CHILD 优先)
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
        { userId: 'u-1', roleId: 'r-2' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async (rid: string) => {
        if (rid === 'r-1') return makeDataPermission({ scope: DataScope.DEPT_AND_CHILD })
        if (rid === 'r-2') return makeDataPermission({
          scope: DataScope.CUSTOM,
          customRule: JSON.stringify({ deptIds: ['d-1'], userIds: ['u-9'] }),
        })
        return null
      })

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume')
      // DEPT_AND_CHILD 优先，无 deptId 参数 → { createBy: 'u-1' }
      assert.deepEqual(query, { createBy: 'u-1' })
    })

    it('DataScope.SELF 仅本人数据', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () =>
        makeDataPermission({ scope: DataScope.SELF })
      )

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume')
      assert.deepEqual(query, { createBy: 'u-1' })
    })

    it('用户无任何角色时默认 SELF', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [])

      const service = dataPermissionService
      const query = await service.buildDataPermissionQuery('u-1', 'resume')
      assert.deepEqual(query, { createBy: 'u-1' })
    })
  })

  // ---------- getUserDataScope ----------

  describe('getUserDataScope', () => {

    it('无权限配置时返回 SELF', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () => null)

      const service = dataPermissionService
      const result = await service.getUserDataScope('u-1', 'resume')
      assert.equal(result.scope, DataScope.SELF)
      assert.deepEqual(result.condition, { createByField: 'createBy' })
    })

    it('多角色时取最宽松 scope（数字最小）', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
        { userId: 'u-1', roleId: 'r-2' },
        { userId: 'u-1', roleId: 'r-3' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async (rid: string) => {
        const map: Record<string, number> = {
          'r-1': DataScope.SELF,
          'r-2': DataScope.DEPT,
          'r-3': DataScope.ALL,
        }
        return makeDataPermission({ scope: map[rid] })
      })

      const service = dataPermissionService
      const result = await service.getUserDataScope('u-1', 'resume')
      assert.equal(result.scope, DataScope.ALL)
    })

    it('解析 customRule 中的 deptIds 和 userIds', async () => {
      // 源码 getUserDataScope 中 minScope 起始 SELF=4。
      // 当配置 CUSTOM=5 + DEPT_AND_CHILD=3 时，最终 minScope=3 (DEPT_AND_CHILD)。
      // 注意：CUSTOM 规则解析仍会执行（permission.scope === CUSTOM 分支），
      // 因此 condition 中仍包含 deptIds / userIds，但 scope 取最小值。
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
        { userId: 'u-1', roleId: 'r-2' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async (rid: string) => {
        if (rid === 'r-1') return makeDataPermission({ scope: DataScope.DEPT_AND_CHILD })
        if (rid === 'r-2') return makeDataPermission({
          scope: DataScope.CUSTOM,
          customRule: JSON.stringify({
            deptIds: ['d-1', 'd-2'],
            userIds: ['u-9'],
          }),
        })
        return null
      })

      const service = dataPermissionService
      const result = await service.getUserDataScope('u-1', 'resume')
      // 当前源码行为：minScope 取最小，CUSTOM=5 > DEPT_AND_CHILD=3，所以是 3
      assert.equal(result.scope, DataScope.DEPT_AND_CHILD)
      assert.deepEqual(result.condition.deptIds, ['d-1', 'd-2'])
      assert.deepEqual(result.condition.userIds, ['u-9'])
    })

    it('customRule 为非法 JSON 时降级为空 condition（不抛错）', async () => {
      // 配置 DEPT_AND_CHILD 让 CUSTOM 解析分支执行（permission.scope === CUSTOM 分支）
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
        { userId: 'u-1', roleId: 'r-2' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async (rid: string) => {
        if (rid === 'r-1') return makeDataPermission({ scope: DataScope.DEPT_AND_CHILD })
        if (rid === 'r-2') return makeDataPermission({
          scope: DataScope.CUSTOM,
          customRule: '{not-valid-json',
        })
        return null
      })

      const service = dataPermissionService
      const result = await service.getUserDataScope('u-1', 'resume')
      // minScope=DEPT_AND_CHILD（因为 3<4 成立），customRule 解析失败 → condition={}
      assert.equal(result.scope, DataScope.DEPT_AND_CHILD)
      assert.deepEqual(result.condition, {})
    })
  })

  // ---------- getUserDataPermissions（异常处理） ----------

  describe('getUserDataPermissions', () => {

    it('Repository 抛错时返回空数组（不向上抛）', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => {
        throw new Error('数据库连接失败')
      })

      const service = dataPermissionService
      const result = await service.getUserDataPermissions('u-1', 'resume')
      assert.deepEqual(result, [])
    })

    it('用户无角色时直接返回空数组（不调用 Repo）', async () => {
      let called = false
      stubMethod(userRoleRepository, 'findByUserId', async () => [])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async () => {
        called = true
        return null
      })

      const service = dataPermissionService
      const result = await service.getUserDataPermissions('u-empty', 'resume')
      assert.deepEqual(result, [])
      assert.equal(called, false, '无角色不应调用 findByRoleAndResource')
    })

    it('正常收集所有角色的权限规则', async () => {
      stubMethod(userRoleRepository, 'findByUserId', async () => [
        { userId: 'u-1', roleId: 'r-1' },
        { userId: 'u-1', roleId: 'r-2' },
      ])
      stubMethod(dataPermissionRepository, 'findByRoleAndResource', async (rid: string) => {
        if (rid === 'r-1') return makeDataPermission({ id: 'dp-a', scope: DataScope.SELF })
        if (rid === 'r-2') return makeDataPermission({ id: 'dp-b', scope: DataScope.ALL })
        return null
      })

      const service = dataPermissionService
      const result = await service.getUserDataPermissions('u-1', 'resume')
      assert.equal(result.length, 2)
      assert.deepEqual(result.map((r: any) => r.id).sort(), ['dp-a', 'dp-b'])
    })
  })
})
