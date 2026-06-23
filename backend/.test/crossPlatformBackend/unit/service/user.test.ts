/**
 * UserService 单元测试
 *
 * 覆盖方法（通过 login/changeOwnPassword 间接测试私有 comparePassword）：
 * - comparePassword 的 bcrypt 模式
 * - comparePassword 的 md5 模式（标记 needChangePassword）
 * - comparePassword 未知格式返回 invalid
 * - login 流程：bcrypt 密码校验通过
 * - login 流程：密码错误抛错
 * - login 流程：账号禁用抛错
 * - login 流程：缺少凭证抛错
 *
 * Mock 策略：
 * 直接 stub Repository 单例 + permissionService 单例的方法，无需第三方 mock 库。
 */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import md5 from 'md5'

import { userRepository } from '@/repository/UserRepository'
import { roleRepository } from '@/repository/RoleRepository'
import { userRoleRepository } from '@/repository/UserRoleRepository'
import { permissionService } from '@/service/PermissionService'
import { UserService } from '@/service/UserService'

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

/**
 * 构造一个 Sequelize-like 的 User 实例
 * 包含 toJSON() 方法返回 plain 对象
 */
function makeUser(overrides: Partial<any> = {}) {
  const plain = {
    id: 'u-1',
    userName: 'tester',
    password: '', // 由调用方设置
    phoneNumber: '13800138000',
    email: 't@example.com',
    avatar: '',
    gender: 'male',
    isAdmin: false,
    status: 1,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  }
  return {
    ...plain,
    toJSON: () => ({ ...plain }),
  }
}

// ============ Tests ============

describe('UserService', () => {

  beforeEach(() => {
    stubSnapshots.length = 0
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ---------- login 流程（间接覆盖 comparePassword） ----------

  describe('login + comparePassword（bcrypt）', () => {

    it('bcrypt 密码匹配，登录成功', async () => {
      const hashed = bcrypt.hashSync('mypassword', 4)
      const user = makeUser({ password: hashed })

      stubMethod(userRepository, 'findByUserName', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: ['admin'],
        permissions: ['user:list'],
        menus: [],
      }))

      const service = new UserService()
      const result = await service.login({ userName: 'tester', password: 'mypassword' })

      assert.ok(result.token, '应返回 token')
      assert.equal(result.userInfo.userName, 'tester')
      assert.equal(result.needChangePassword, undefined, 'bcrypt 不需要改密')
      assert.deepEqual(result.permissions.roles, ['admin'])
    })

    it('bcrypt 密码错误抛 "用户不存在或密码错误"', async () => {
      const hashed = bcrypt.hashSync('mypassword', 4)
      const user = makeUser({ password: hashed })

      stubMethod(userRepository, 'findByUserName', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: [], permissions: [], menus: [],
      }))

      const service = new UserService()
      await assert.rejects(
        () => service.login({ userName: 'tester', password: 'wrong' }),
        /用户不存在或密码错误/
      )
    })
  })

  describe('login + comparePassword（md5）', () => {

    it('md5 密码匹配，登录成功且标记 needChangePassword', async () => {
      const plain = 'oldpass'
      const hashed = md5(plain)
      const user = makeUser({ password: hashed })

      stubMethod(userRepository, 'findByUserName', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: ['user'], permissions: [], menus: [],
      }))

      const service = new UserService()
      const result = await service.login({ userName: 'tester', password: plain })

      assert.ok(result.token)
      assert.equal(result.needChangePassword, true, 'md5 账户需强制改密')
    })

    it('md5 密码错误抛错', async () => {
      const hashed = md5('correct')
      const user = makeUser({ password: hashed })

      stubMethod(userRepository, 'findByUserName', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: [], permissions: [], menus: [],
      }))

      const service = new UserService()
      await assert.rejects(
        () => service.login({ userName: 'tester', password: 'wrong' }),
        /用户不存在或密码错误/
      )
    })
  })

  describe('login 校验分支', () => {

    it('未知密码格式（既不是 bcrypt 也不是 md5）抛错', async () => {
      const user = makeUser({ password: 'some-garbage-format' })

      stubMethod(userRepository, 'findByUserName', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: [], permissions: [], menus: [],
      }))

      const service = new UserService()
      await assert.rejects(
        () => service.login({ userName: 'tester', password: 'any' }),
        /用户不存在或密码错误/
      )
    })

    it('缺账号标识抛错', async () => {
      const service = new UserService()
      await assert.rejects(
        () => service.login({ password: 'x' } as any),
        /账号错误/
      )
    })

    it('缺密码抛错', async () => {
      const service = new UserService()
      await assert.rejects(
        () => service.login({ userName: 'tester' } as any),
        /密码不能为空/
      )
    })

    it('用户不存在抛错', async () => {
      stubMethod(userRepository, 'findByUserName', async () => null)
      const service = new UserService()
      await assert.rejects(
        () => service.login({ userName: 'nobody', password: 'x' }),
        /用户不存在或密码错误/
      )
    })

    it('账号已禁用（status=0）抛错', async () => {
      const hashed = bcrypt.hashSync('p', 4)
      const user = makeUser({ password: hashed, status: 0 })

      stubMethod(userRepository, 'findByUserName', async () => user)

      const service = new UserService()
      await assert.rejects(
        () => service.login({ userName: 'tester', password: 'p' }),
        /账号已被禁用/
      )
    })

    it('手机号登录分支', async () => {
      const hashed = bcrypt.hashSync('p', 4)
      const user = makeUser({ password: hashed, phoneNumber: '13900000000' })

      stubMethod(userRepository, 'findByCredentials', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: [], permissions: [], menus: [],
      }))

      const service = new UserService()
      const result = await service.login({ phoneNumber: '13900000000', password: 'p' })
      assert.equal(result.userInfo.userName, 'tester')
    })

    it('account 字段格式为手机号时走 findByCredentials', async () => {
      const hashed = bcrypt.hashSync('p', 4)
      const user = makeUser({ password: hashed })

      stubMethod(userRepository, 'findByCredentials', async () => user)
      stubMethod(permissionService, 'getUserPermissions', async () => ({
        roles: [], permissions: [], menus: [],
      }))

      const service = new UserService()
      const result = await service.login({ account: '13800138000', password: 'p' })
      assert.ok(result.token)
    })
  })
})
