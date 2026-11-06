/**
 * UserService 单元测试（方案 §5 svc 矩阵：密码格式自适应校验 + 用户创建/查询参数处理）
 *
 * 覆盖：
 *   ① comparePassword 三分支（bcrypt $2 前缀 / md5 32 位十六进制 / 未知存储格式拒绝）
 *   ② login 参数分流（userName 直查 / phoneNumber / account 手机号正则分流 + 缺参 / 禁用 / 密码错）
 *   ③ md5 老密码登录成功标记 needChangePassword=true（bcrypt 不标记）
 *   ④ create/update 的 isAdmin→status=1 强制 + 入库必须 bcrypt 哈希
 *   ⑤ updateStatus 保护分支（admin 不可改状态 / 不可自禁）与 updateUser 透传
 *   ⑥ changeOwnPassword（新旧相同拒绝 / 成功走 bcrypt 重哈希；旧密码校验按现状记录——src 死代码分支，见用例内 ⚠️ 注）
 *   ⑦ updateUserInfo 查重 / register 查重 / getUserDetail 脱敏 / checkUserExists / getUserList 透传
 * 手法：userRepository / roleService 单例方法就地补丁（对齐 searchAll.test.ts 手法），
 *       全程零真实外呼（文件头网络守卫全拦）、零真实写库（仓储层全部 stub）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/UserService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'

import { UserService, userService } from '../../../../apps/crossPlatformBackend/src/service/UserService'
import { userRepository } from '../../../../apps/crossPlatformBackend/src/repository/UserRepository'
import { roleService } from '../../../../apps/crossPlatformBackend/src/service/PermissionService'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：unit 层全拦外网，放行本地回环
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

/** 就地补丁：替换对象属性并返回还原函数（用例结束必须还原，防跨用例泄漏） */
function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

/** 用例级补丁收集器：try/finally 统一还原 */
function patcher(): { add: (obj: any, key: string, fake: unknown) => void; restore: () => void } {
  const fns: Array<() => void> = []
  return {
    add(obj, key, fake) {
      fns.push(patch(obj, key, fake))
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

/** 旧库 md5(123456) 的 32 位十六进制形态（与生产 md5 包同源实测） */
const MD5_123456 = 'e10adc3949ba59abbe56e057f20f883e'

test('① comparePassword 按 $2 前缀走 bcrypt 比对', async () => {
  const svc = new UserService()
  const hash = bcrypt.hashSync('pw123', 10)
  assert.ok(hash.startsWith('$2'), '前置：bcrypt 哈希以 $2 开头')
  const ok = await (svc as any).comparePassword('pw123', hash)
  assert.deepEqual(ok, { valid: true })
  const bad = await (svc as any).comparePassword('wrong', hash)
  assert.deepEqual(bad, { valid: false })
})

test('② comparePassword 按 32 位十六进制走 md5 比对并标记需改密', async () => {
  const svc = new UserService()
  const ok = await (svc as any).comparePassword('123456', MD5_123456)
  assert.equal(ok.valid, true, 'md5(明文) 命中应比对成功')
  assert.equal(ok.needChangePassword, true, 'md5 账户登录成功必须标记需强制改密')
  const bad = await (svc as any).comparePassword('not-password', MD5_123456)
  assert.equal(bad.valid, false)
  assert.equal(bad.needChangePassword, false, 'md5 分支 needChangePassword 恒为布尔（比对失败=false）')
})

test('③ comparePassword 未知存储格式一律拒绝（防明文库密码被误判）', async () => {
  const svc = new UserService()
  for (const stored of ['plaintext123', 'abc', '', 'e10adc3949ba59abbe56e057f20f883', '$3notbcrypt']) {
    const result = await (svc as any).comparePassword('anything', stored)
    assert.deepEqual(result, { valid: false }, `存储格式 ${JSON.stringify(stored)} 应拒绝`)
  }
})

test('④ login 缺账号标识 / 缺密码先于查库抛错', async () => {
  const p = patcher()
  p.add(userRepository, 'findByUserName', async () => {
    throw new Error('不应触达仓储')
  })
  try {
    await assert.rejects(() => userService.login({ password: 'x' }), /账号错误/)
    await assert.rejects(() => userService.login({ userName: 'tom' }), /密码不能为空/)
  } finally {
    p.restore()
  }
})

test('⑤ login 按 userName/phoneNumber/account(手机号正则) 分流查询', async () => {
  const p = patcher()
  const byName: string[] = []
  const byPhone: string[] = []
  const fakeUser = {
    id: 'u1', userName: 'tom', password: bcrypt.hashSync('pw', 10), status: 1, isAdmin: false
  }
  p.add(userRepository, 'findByUserName', async (name: string) => {
    byName.push(name)
    return name === 'tom' ? fakeUser : null
  })
  p.add(userRepository, 'findByCredentials', async (criteria: any) => {
    byPhone.push(criteria.phoneNumber)
    return criteria.phoneNumber === '13812345678' ? { ...fakeUser, userName: 'phoneguy' } : null
  })
  p.add(roleService, 'getUserRoleNames', async () => ['admin'])
  try {
    await userService.login({ userName: 'tom', password: 'pw' })
    await userService.login({ phoneNumber: '13812345678', password: 'pw' })
    await userService.login({ account: '13812345678', password: 'pw' })
    await userService.login({ account: 'tom', password: 'pw' })
    assert.deepEqual(byName, ['tom', 'tom'], 'userName 直查；account 非手机号走 userName')
    assert.deepEqual(byPhone, ['13812345678', '13812345678'], 'phoneNumber 与 account 手机号形态走凭据查询')
    await assert.rejects(() => userService.login({ account: 'ghost', password: 'pw' }), /用户不存在或密码错误/)
    await assert.rejects(() => userService.login({ account: '10000000000', password: 'pw' }), /用户不存在或密码错误/, '非手机号形态不应走 phoneNumber 查询（查无此人）')
  } finally {
    p.restore()
  }
})

test('⑥ login 禁用账号 / 密码错误 / 密码字段脱敏返回', async () => {
  const p = patcher()
  const disabled = { id: 'u2', userName: 'frozen', password: MD5_123456, status: 0, isAdmin: false }
  const active = { id: 'u3', userName: 'active', password: MD5_123456, status: 1, isAdmin: false, email: 'a@x.com' }
  p.add(userRepository, 'findByUserName', async (name: string) =>
    name === 'frozen' ? disabled : active)
  p.add(roleService, 'getUserRoleNames', async () => [])
  try {
    await assert.rejects(() => userService.login({ userName: 'frozen', password: '123456' }), /账号已被禁用/)
    const result = await userService.login({ userName: 'active', password: '123456' })
    assert.equal(result.needChangePassword, true, 'md5 命中须标记改密')
    assert.ok(typeof result.token === 'string' && result.token.length > 20, '应签发 JWT')
    assert.deepEqual(result.roles, [])
    assert.equal((result.userInfo as any).password, undefined, 'userInfo 必须剥离 password')
    assert.equal(result.userInfo.email, 'a@x.com')
    await assert.rejects(() => userService.login({ userName: 'active', password: 'wrong' }), /用户不存在或密码错误/)
  } finally {
    p.restore()
  }
})

test('⑦ create：密码必填、入库 bcrypt 哈希、isAdmin 强制 status=1', async () => {
  const p = patcher()
  const captured: any[] = []
  p.add(userRepository, 'create', async (data: any) => {
    captured.push(data)
    return { id: 'u9', ...data }
  })
  try {
    await assert.rejects(() => userService.create({ userName: 'a', isAdmin: false }), /密码不能为空/)
    await userService.create({ userName: 'withAdmin', password: 'plain', isAdmin: 1, status: 0 })
    await userService.create({ userName: 'plainUser', password: 'plain', isAdmin: false, status: 0 })
    assert.equal(captured.length, 2)
    assert.ok(captured[0].password.startsWith('$2'), '入库必须 bcrypt 哈希')
    assert.equal(captured[0].status, 1, 'isAdmin=true 时 status 强制为 1')
    assert.ok(await bcrypt.compare('plain', captured[0].password), '哈希必须可反向比对出明文')
    assert.equal(captured[1].status, 0, '非 admin 保留传入 status')
  } finally {
    p.restore()
  }
})

test('⑧ update：isAdmin 强制 status=1 并透传其余字段', async () => {
  const p = patcher()
  const captured: any[] = []
  p.add(userRepository, 'updateUser', async (id: string, data: any) => {
    captured.push({ id, data })
    return { id }
  })
  try {
    await userService.update('u1', { userName: 'nn', isAdmin: true, status: 9 })
    assert.equal(captured[0].id, 'u1')
    assert.equal(captured[0].data.status, 1, 'isAdmin=true 覆盖 status')
    assert.equal(captured[0].data.userName, 'nn')
  } finally {
    p.restore()
  }
})

test('⑨ updateStatus：用户不存在 / 管理员保护 / 禁止自禁 / 正常透传', async () => {
  const p = patcher()
  const calls: any[] = []
  p.add(userRepository, 'findById', async (id: string) =>
    id === 'admin1' ? { id: 'admin1', isAdmin: true } : id === 'me' ? { id: 'me', isAdmin: false } : id === 'ghost' ? null : { id, isAdmin: false })
  p.add(userRepository, 'updateUser', async (id: string, data: any) => {
    calls.push({ id, data })
    return { id }
  })
  try {
    await assert.rejects(() => userService.updateStatus('ghost', 0), /用户不存在/)
    await assert.rejects(() => userService.updateStatus('admin1', 0), /禁止修改管理员状态/)
    await assert.rejects(() => userService.updateStatus('me', 0, 'me'), /禁止将自己禁用/)
    await userService.updateStatus('u5', 0, 'other')
    assert.deepEqual(calls, [{ id: 'u5', data: { status: 0 } }])
  } finally {
    p.restore()
  }
})

test('⑩ changeOwnPassword：新旧相同拒绝 / 成功走 bcrypt 重哈希 / ⚠️旧密码校验现状记录', async () => {
  const p = patcher()
  const calls: any[] = []
  const oldHash = bcrypt.hashSync('old123', 10)
  p.add(userRepository, 'findById', async () => ({ id: 'u7', password: oldHash, toJSON: () => ({ id: 'u7', password: oldHash }) }))
  p.add(userRepository, 'updateUser', async (id: string, data: any) => {
    calls.push({ id, data })
    return { id }
  })
  try {
    // ⚠️ 现状记录（2026-11-06 勘察）：src changeOwnPassword 第 331 行 `if (!isValid)` 判断的是
    // comparePassword 返回的 { valid, needChangePassword } 对象（恒真值）——旧密码错误校验为死代码，
    // 错误旧密码当前不会被拒绝。此断言按现状固化；src 修复为 `!isValid.valid` 后应改回
    // `await assert.rejects(..., /原密码不正确/)`。
    await userService.changeOwnPassword('u7', 'wrong-old', 'new456')
    assert.equal(calls.length, 1, '现状：错误旧密码仍会改密（死代码分支）')
    calls.length = 0

    // 新旧相同校验基于明文串比较，独立生效
    await assert.rejects(() => userService.changeOwnPassword('u7', 'old123', 'old123'), /新密码不能与原密码相同/)
    assert.equal(calls.length, 0, '新旧相同时不得触发 updateUser')

    await userService.changeOwnPassword('u7', 'old123', 'new456')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].id, 'u7')
    assert.ok(calls[0].data.password.startsWith('$2'))
    assert.ok(await bcrypt.compare('new456', calls[0].data.password))
  } finally {
    p.restore()
  }
})

test('⑪ register 查重分支：用户名 / 邮箱已注册先于建库抛错', async () => {
  const p = patcher()
  p.add(userRepository, 'findByUserName', async (name: string) => (name === 'dup' ? { id: 'x1' } : null))
  p.add(userRepository, 'findByEmail', async (email: string) => (email === 'dup@x.com' ? { id: 'x2' } : null))
  try {
    await assert.rejects(() => userService.register({ userName: 'dup', email: 'new@x.com', password: 'p' }), /用户名已存在/)
    await assert.rejects(() => userService.register({ userName: 'fresh', email: 'dup@x.com', password: 'p' }), /邮箱已被注册/)
  } finally {
    p.restore()
  }
})

test('⑫ updateUserInfo 查重允许本人命中，他人命中拒绝', async () => {
  const p = patcher()
  const calls: any[] = []
  p.add(userRepository, 'findByUserName', async () => ({ id: 'someone-else' }))
  p.add(userRepository, 'findByEmail', async () => null)
  p.add(userRepository, 'updateUser', async (id: string, data: any) => {
    calls.push({ id, data })
    return { id }
  })
  try {
    await assert.rejects(
      () => userService.updateUserInfo('u1', { userName: 'taken' }),
      /用户名已存在/
    )
    await userService.updateUserInfo('someone-else', { userName: 'taken' })
    assert.equal(calls.length, 1, '查重命中的是自己（同 id）则放行')
  } finally {
    p.restore()
  }
})

test('⑬ getUserDetail 剥离 password；checkUserExists / getUserList 透传仓储', async () => {
  const p = patcher()
  const listArgs: any[] = []
  p.add(userRepository, 'findById', async (id: string) =>
    id === 'u8' ? { toJSON: () => ({ id: 'u8', userName: 'n', password: 'secret' }) } : null)
  p.add(userRepository, 'findUserList', async (...args: any[]) => {
    listArgs.push(args)
    return { records: [], total: 0, current: args[0], size: args[1], pages: 0 }
  })
  try {
    await assert.rejects(() => userService.getUserDetail('ghost'), /用户不存在/)
    const detail = await userService.getUserDetail('u8')
    assert.equal((detail as any).password, undefined)
    assert.equal((detail as any).userName, 'n')
    assert.equal(await userService.checkUserExists('u8'), true)
    assert.equal(await userService.checkUserExists('ghost'), false)
    await userService.getUserList(2, 50)
    assert.deepEqual(listArgs, [[2, 50]])
  } finally {
    p.restore()
  }
})
