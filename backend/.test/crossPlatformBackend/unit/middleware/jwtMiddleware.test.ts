/**
 * jwtMiddleware 单测（Wave2 mu / 方案 §5 矩阵 middleware 全部）
 *
 * 覆盖 jwtMust（路由级强鉴权）与 jwtMiddleware（全局软解析）两条链：
 * ① jwtMust 无 token → 401 + 契约响应体；② 伪造 token → 401；③ 合法 token 但 payload 缺 id → 401；
 * ④ 合法 token + 用户存在 → next 调用 + ctx.user/decode/state.user 挂载；
 * ⑤ 合法 token 但用户已删除 → 401；⑥ 复用全局 jwtMiddleware 已解析结果（不重复查库）；
 * ⑦ dev 环境 + 本地回环自动放行（按 user_roles admin 角色链查用户，双轨收敛）；dev + 非本地 IP 不放行；
 * ⑧ Blade-Auth 主校验头：纯 JWT / Bearer 前缀 / bladeauth 小写形态均可过；
 *    Authorization 优先于 Blade-Auth（前者无效时后者不兜底——按现状断言）；
 * ⑨ 全局 jwtMiddleware：无 token / 伪造 token 均不炸且 next 照常、合法 token 挂 decode + user；
 * ⑩ 滑动续期（2026-10-05）：剩余寿命不足一半时下发 X-Renewed-Token，长效令牌不续。
 *
 * stub 手法：覆写 User.findOne（Sequelize 模型静态方法，仅测试进程内存活；
 * node --test 每文件独立子进程，不跨文件泄漏），全程不真实查库；
 * 网络守卫 patchNetworkGuard({ allowLocal:true, allowHosts:[DATABASE_HOST] })——
 * import 链若触发 db.ts 的 fire-and-forget authenticate（守卫文档约定放行测试库主机），
 * 其余一切外呼照拦（方案 §6）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/jwtMiddleware.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Context, Next } from 'koa'
import { jwtMiddleware, jwtMust } from '../../../../apps/crossPlatformBackend/src/middleware/jwtMiddleware'
// 用 src/utils 的 jwt 相关函数签名 token（走真实 @behind/utils 实现，非测试自造）
import { jwtEncryption, jwtDecryption } from '../../../../apps/crossPlatformBackend/src/utils'
import User from '../../../../apps/crossPlatformBackend/src/schema/user'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import { createMockCtx } from '../../helpers/ctx'

// 网络零外呼守卫（方案 §6）：unit 层全拦外呼；DATABASE_HOST 由 dotenv -e .env.development 注入，
// 放行其作为测试基础设施主机（守卫注释：拦业务性外呼，不拦测试 DB 的 fire-and-forget authenticate）
before(async () => {
  const dbHosts = process.env.DATABASE_HOST ? [process.env.DATABASE_HOST] : []
  patchNetworkGuard({ allowLocal: true, allowHosts: dbHosts })
  // 覆写 User.findOne：中间件测试不依赖真实库数据
  ;(User as unknown as { findOne: unknown }).findOne = async (options?: { where?: Record<string, unknown> }) => {
    findOneCalls.push(options?.where ?? {})
    return findOneResult
  }
  // 双轨收敛（2026-11-19 §8.3）：dev 放行链改查 Role→UserRole→User 三步，
  // 同步 stub 前两步（不依赖真实库；unit 层网络守卫也会拦掉真实查询）
  const Role = (await import('../../../../apps/crossPlatformBackend/src/schema/role')).default
  const UserRole = (await import('../../../../apps/crossPlatformBackend/src/schema/userRole')).default
  originalRoleFindOne = (Role as unknown as { findOne: unknown }).findOne
  originalUserRoleFindOne = (UserRole as unknown as { findOne: unknown }).findOne
  ;(Role as unknown as { findOne: unknown }).findOne = async (options?: { where?: Record<string, unknown> }) =>
    roleFindOneResult
  ;(UserRole as unknown as { findOne: unknown }).findOne = async (options?: { where?: Record<string, unknown> }) =>
    userRoleFindOneResult
})
after(() => {
  restoreNetworkGuard()
  ;(User as unknown as { findOne: unknown }).findOne = originalFindOne
})

/** findOne 调用记录（原静态方法保存/恢复） */
const originalFindOne = (User as unknown as { findOne: unknown }).findOne
let findOneCalls: Array<Record<string, unknown>> = []
let findOneResult: unknown = null

/** dev 放行链 stub（双轨收敛后 Role→UserRole→User 三步直查） */
// eslint-disable-next-line prefer-const
let originalRoleFindOne: unknown = null
let originalUserRoleFindOne: unknown = null
let roleFindOneResult: unknown = { id: 'role-admin', name: 'admin', status: 1 }
let userRoleFindOneResult: unknown = { userId: 'u-admin', roleId: 'role-admin' }

/** 每个用例前重置 stub 状态（node:test 单文件内串行执行，无并发互踩） */
function resetStub(user: unknown): void {
  findOneCalls = []
  findOneResult = user
}

const noopNext: Next = async () => {
  nextCalls++
}
let nextCalls = 0

/** 带调用计数的 next */
before(() => {
  nextCalls = 0
})

/** 签一个标准用户 token（payload.id 指向 stub 用户） */
const signToken = (id: string, expiresIn?: string) => jwtEncryption({ id, userName: 'tester' }, undefined, expiresIn)

/** 从 ctx 中读 jwtMust 写入的契约响应体 */
const bodyOf = (ctx: Context) => ctx.body as { code: number; success: boolean; msg: string; data: unknown }

/** 跑一次 jwtMust 并返回观测结果 */
async function runJwtMust(init: Record<string, unknown> = {}, requestHeaders: Record<string, string> = {}) {
  nextCalls = 0
  const headers: Record<string, string> = {}
  const ctx = createMockCtx(init, { requestHeaders, headers })
  await jwtMust(ctx, noopNext)
  return { ctx, headers, nextCalled: nextCalls > 0 }
}

test('① jwtMust 无 token → 401 + 契约响应体（success:false / code:401）', async () => {
  resetStub(null)
  const { ctx, nextCalled, headers } = await runJwtMust({ ip: '203.0.113.10' })
  assert.equal(nextCalled, false, '未登录不应放行 next')
  assert.equal(ctx.status, 401)
  const body = bodyOf(ctx)
  assert.equal(body.success, false)
  assert.equal(body.code, 401)
  assert.equal(body.msg, '未登录或缺少凭证')
  assert.equal(body.data, null)
  assert.equal(headers['X-Renewed-Token'], undefined)
})

test('② jwtMust 伪造 token（乱串）→ 401 登录凭证无效或已过期', async () => {
  resetStub(null)
  const { ctx, nextCalled } = await runJwtMust(
    { ip: '203.0.113.10' },
    { authorization: 'Bearer not-a-real-jwt-token' }
  )
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  assert.equal(bodyOf(ctx).msg, '登录凭证无效或已过期')
})

test('③ jwtMust 合法 token 但 payload 缺 id → 401 登录状态异常', async () => {
  resetStub(null)
  const token = jwtEncryption({ userName: 'no-id-user' }, undefined, '5m')
  const { ctx, nextCalled } = await runJwtMust({ ip: '203.0.113.10' }, { authorization: `Bearer ${token}` })
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  assert.equal(bodyOf(ctx).msg, '登录状态异常：缺少用户ID')
})

test('④ jwtMust 合法 token + 用户存在 → next 放行且挂载 user/decode/state.user', async () => {
  const fakeUser = { id: 'u-1001', userName: 'tester', status: 1 }
  resetStub(fakeUser)
  const token = signToken('u-1001', '48h')
  const { ctx, nextCalled } = await runJwtMust({ ip: '203.0.113.10' }, { authorization: `Bearer ${token}` })
  assert.equal(nextCalled, true, '有效凭证应放行')
  assert.equal(ctx.status, 200)
  assert.deepEqual((ctx as unknown as { user: unknown }).user, fakeUser)
  const decode = (ctx as unknown as { decode: { id?: string } }).decode
  assert.equal(decode?.id, 'u-1001')
  assert.deepEqual(ctx.state.user, fakeUser)
  assert.deepEqual(findOneCalls, [{ id: 'u-1001' }], '应按 payload.id 查询用户')
})

test('⑤ jwtMust 合法 token 但用户不存在 → 401 用户不存在或已删除', async () => {
  resetStub(null)
  const token = signToken('u-gone', '5m')
  const { ctx, nextCalled } = await runJwtMust({ ip: '203.0.113.10' }, { authorization: `Bearer ${token}` })
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  assert.equal(bodyOf(ctx).msg, '用户不存在或已删除')
})

test('⑥ jwtMust 复用全局中间件已解析的 user+decode → 直接放行且不查库', async () => {
  const fakeUser = { id: 'u-1001', userName: 'tester', status: 1 }
  resetStub(fakeUser)
  const { ctx, nextCalled } = await runJwtMust({
    ip: '203.0.113.10',
    user: fakeUser,
    decode: { id: 'u-1001' }
  })
  assert.equal(nextCalled, true)
  assert.deepEqual(findOneCalls, [], '已有解析结果时不应再查库')
  assert.deepEqual(ctx.state.user, fakeUser)
})

test('⑦ jwtMust dev 环境 + 本地回环 → 按 user_roles admin 角色查库自动放行；dev + 非本地 IP 不放行', async () => {
  const prevEnv = process.env.NODE_ENV
  const fakeAdmin = { id: 'u-admin', userName: 'admin', status: 1 }
  try {
    process.env.NODE_ENV = 'development'
    // 本地回环：自动放行（双轨收敛：isAdmin 列已删，dev 放行链改查 role/userRole/User 三步；
    // 这里只 stub User.findOne 收到 { id, status } 形态即视为命中 admin 用户链路）
    resetStub(fakeAdmin)
    const local = await runJwtMust({ ip: '127.0.0.1' })
    assert.equal(local.nextCalled, true, 'dev + 127.0.0.1 应放行')
    assert.deepEqual(
      findOneCalls.find((w) => 'id' in w && 'status' in w),
      { id: 'u-admin', status: 1 },
      'dev 放行最终应按 { id, status } 查用户（admin 角色链路已在上游解析）'
    )
    assert.deepEqual((local.ctx as unknown as { user: unknown }).user, fakeAdmin)

    // dev + 私网地址等同外部网络：不放行（无 token → 401）
    resetStub(fakeAdmin)
    const lan = await runJwtMust({ ip: '192.168.1.5' })
    assert.equal(lan.nextCalled, false, 'dev + 非回环 IP 不应放行')
    assert.equal(lan.ctx.status, 401)
  } finally {
    process.env.NODE_ENV = prevEnv
  }
})

test('⑧ Blade-Auth 主校验头：纯 JWT / Bearer 前缀 / bladeauth 小写均可过；Authorization 优先于 Blade-Auth', async () => {
  const fakeUser = { id: 'u-1001', userName: 'tester', status: 1 }
  const token = signToken('u-1001', '5m')

  // 纯 JWT（无 Bearer 前缀）
  resetStub(fakeUser)
  const plain = await runJwtMust({ ip: '203.0.113.10' }, { 'blade-auth': token })
  assert.equal(plain.nextCalled, true, 'Blade-Auth 纯 JWT 应通过')
  assert.deepEqual(findOneCalls, [{ id: 'u-1001' }])

  // Bearer 前缀形态（Koa 头键统一小写存取，mock 同口径）
  resetStub(fakeUser)
  const prefixed = await runJwtMust({ ip: '203.0.113.10' }, { 'blade-auth': `Bearer ${token}` })
  assert.equal(prefixed.nextCalled, true, 'Blade-Auth Bearer 前缀应通过')

  // bladeauth 全小写形态
  resetStub(fakeUser)
  const lower = await runJwtMust({ ip: '203.0.113.10' }, { bladeauth: token })
  assert.equal(lower.nextCalled, true, 'bladeauth 小写头应通过')

  // Authorization 优先：Authorization 携带伪造 token 时，有效 Blade-Auth 不兜底（现状行为）
  resetStub(fakeUser)
  const conflict = await runJwtMust(
    { ip: '203.0.113.10' },
    { authorization: 'Bearer forged-token', 'blade-auth': token }
  )
  assert.equal(conflict.nextCalled, false, 'Authorization 优先且无效时 Blade-Auth 不兜底')
  assert.equal(conflict.ctx.status, 401)
})

test('⑨ 全局 jwtMiddleware：无 token / 伪造 token 均不炸且 next 照常；合法 token 挂 decode + user', async () => {
  const fakeUser = { id: 'u-1001', userName: 'tester', status: 1 }

  // 无 token：直接 next
  resetStub(fakeUser)
  const noToken = createMockCtx({ ip: '203.0.113.10' })
  await jwtMiddleware(noToken, noopNext)
  assert.equal(nextCalls, 1)
  assert.equal((noToken as unknown as { decode: unknown }).decode, undefined)
  assert.equal((noToken as unknown as { user: unknown }).user, undefined)

  // 伪造 token：解密错误被吞，next 照常调用
  const forged = createMockCtx({ ip: '203.0.113.10' }, { requestHeaders: { authorization: 'Bearer garbage' } })
  await jwtMiddleware(forged, noopNext)
  assert.equal(nextCalls, 2, '伪造 token 不应中断管线')
  assert.equal((forged as unknown as { decode: unknown }).decode, undefined)

  // 合法 token：decode + user 均挂载（stub 查库返回用户）
  const token = signToken('u-1001', '48h')
  const okCtx = createMockCtx({ ip: '203.0.113.10' }, { requestHeaders: { authorization: `Bearer ${token}` } })
  await jwtMiddleware(okCtx, noopNext)
  assert.equal(nextCalls, 3)
  const decode = (okCtx as unknown as { decode: { id?: string } }).decode
  assert.equal(decode?.id, 'u-1001')
  assert.deepEqual((okCtx as unknown as { user: unknown }).user, fakeUser)
})

test('⑩ 滑动续期：短效令牌（剩余寿命不足一半）下发 X-Renewed-Token；长效令牌不续', async () => {
  const fakeUser = { id: 'u-1001', userName: 'tester', status: 1 }

  // 短效：60s 寿命，剩余 ~60s < halfLife(=max(30,60)=60) → 续期
  resetStub(fakeUser)
  const shortHeaders: Record<string, string> = {}
  const shortCtx = createMockCtx(
    { ip: '203.0.113.10' },
    { requestHeaders: { authorization: `Bearer ${signToken('u-1001', '60s')}` }, headers: shortHeaders }
  )
  await jwtMiddleware(shortCtx, noopNext)
  const renewed = shortHeaders['X-Renewed-Token']
  assert.ok(renewed, '短效令牌应下发续期头')
  const renewedPayload = jwtDecryption(renewed) as { id?: string }
  assert.equal(renewedPayload.id, 'u-1001', '续期令牌应可解析且保留用户 id')

  // 长效：48h 寿命，剩余远大于 halfLife → 不续
  resetStub(fakeUser)
  const longHeaders: Record<string, string> = {}
  const longCtx = createMockCtx(
    { ip: '203.0.113.10' },
    { requestHeaders: { authorization: `Bearer ${signToken('u-1001', '48h')}` }, headers: longHeaders }
  )
  await jwtMiddleware(longCtx, noopNext)
  assert.equal(longHeaders['X-Renewed-Token'], undefined, '长效令牌不应续期')
})
