/**
 * permission/roleMust 单测（Wave2 mu / 方案 §5 矩阵）
 *
 * 覆盖（按 src/middleware/permission/index.ts 实际行为）：
 * ① 有效 token + 角色命中（admin）→ next 放行；
 * ② 有效 token + 角色不命中（普通用户）→ 403，msg 含所需角色名；
 * ③ 无 token → 401 未登录或登录已过期；
 * ④ 伪造 token（解析失败）→ 401（且不调 roleService）；
 * ⑤ roleService 异常 → 500 权限检查失败；
 * ⑥ 多角色命中其一即放行（hasRole = roles.some）；
 * ⑦ dev 环境 + 本地回环直接放行（跳过角色检查）；dev + 非回环 IP 不放行。
 *
 * stub 手法：覆写 roleService 实例方法 getUserRoleNames（遮蔽原型方法，仅测试进程内存活），
 * 不触真实库；守卫 patchNetworkGuard({allowLocal:true, allowHosts:[DATABASE_HOST]})——
 * import 链经 repository 加载 db.ts 的 fire-and-forget authenticate 放行测试库主机，其余外呼照拦。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/permission/roleMust.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Context, Next } from 'koa'
import log4js from 'log4js'
import { roleMust } from '../../../../../apps/crossPlatformBackend/src/middleware/permission'
import { roleService } from '../../../../../apps/crossPlatformBackend/src/service/PermissionService'
import { jwtEncryption } from '../../../../../apps/crossPlatformBackend/src/utils'
import { patchNetworkGuard, restoreNetworkGuard } from '../../../helpers/no-network'
import { createMockCtx } from '../../../helpers/ctx'

// 网络零外呼守卫（方案 §6）
before(() => {
  const dbHosts = process.env.DATABASE_HOST ? [process.env.DATABASE_HOST] : []
  patchNetworkGuard({ allowLocal: true, allowHosts: dbHosts })
})
after(() => restoreNetworkGuard())

// 收尾关闭 log4js 文件流（permission 中间件 import log4j，防测试进程挂起）
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** getUserRoleNames stub 的原实例方法（模块加载时保存） */
const originalGetUserRoleNames = (roleService as unknown as { getUserRoleNames: unknown }).getUserRoleNames
let stubRoleNames: string[] | null = null
let stubShouldThrow = false
let stubCalls = 0

/** 安装/重置 stub */
function resetRoleStub(names: string[] | null, shouldThrow = false): void {
  stubRoleNames = names
  stubShouldThrow = shouldThrow
  stubCalls = 0
  ;(roleService as unknown as { getUserRoleNames: unknown }).getUserRoleNames = async () => {
    stubCalls++
    if (stubShouldThrow) throw new Error('db down')
    return stubRoleNames ?? []
  }
}

after(() => {
  ;(roleService as unknown as { getUserRoleNames: unknown }).getUserRoleNames = originalGetUserRoleNames
})

let nextCalls = 0
const countingNext: Next = async () => {
  nextCalls++
}

const signToken = (id: string) => jwtEncryption({ id, userName: 'tester' }, undefined, '5m')
const authHeaders = (id: string) => ({ authorization: `Bearer ${signToken(id)}` })

/** 跑一次 roleMust(['admin']) 并返回观测结果 */
async function runRoleMust(overrides: Record<string, unknown> = {}, requestHeaders: Record<string, string> = {}) {
  nextCalls = 0
  const headers: Record<string, string> = {}
  const ctx = createMockCtx(overrides, { requestHeaders, headers })
  const middleware = roleMust('admin')
  await middleware(ctx, countingNext)
  return { ctx, nextCalled: nextCalls > 0 }
}

const bodyOf = (ctx: Context) => ctx.body as { code?: number; success?: boolean; msg?: string }

test('① 有效 token + admin 角色命中 → next 放行', async () => {
  resetRoleStub(['admin'])
  const { ctx, nextCalled } = await runRoleMust({ ip: '203.0.113.10' }, authHeaders('u-admin'))
  assert.equal(nextCalled, true, 'admin 角色应放行')
  assert.equal(ctx.status, 200)
  assert.equal(stubCalls, 1)
})

test('② 有效 token + 普通用户角色 → 403 且 msg 含所需角色名', async () => {
  resetRoleStub(['user'])
  const { ctx, nextCalled } = await runRoleMust({ ip: '203.0.113.10' }, authHeaders('u-user'))
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 403)
  const body = bodyOf(ctx)
  assert.equal(body.success, false)
  assert.equal(body.code, 403)
  assert.equal(body.msg, '权限不足，需要角色: admin')
})

test('③ 无 token → 401 未登录或登录已过期（不调 roleService）', async () => {
  resetRoleStub(['admin'])
  const { ctx, nextCalled } = await runRoleMust({ ip: '203.0.113.10' })
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  const body = bodyOf(ctx)
  assert.equal(body.success, false)
  assert.equal(body.code, 401)
  assert.equal(body.msg, '未登录或登录已过期')
  assert.equal(stubCalls, 0, '无 token 不应触达角色服务')
})

test('④ 伪造 token（JWT 解析失败）→ 401 且不调 roleService', async () => {
  resetRoleStub(['admin'])
  const { ctx, nextCalled } = await runRoleMust(
    { ip: '203.0.113.10' },
    { authorization: 'Bearer totally-forged' }
  )
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  assert.equal(bodyOf(ctx).code, 401)
  assert.equal(stubCalls, 0, '解析失败拿不到 userId，不应触达角色服务')
})

test('⑤ roleService.getUserRoleNames 抛错 → 500 权限检查失败', async () => {
  resetRoleStub(null, true)
  const { ctx, nextCalled } = await runRoleMust({ ip: '203.0.113.10' }, authHeaders('u-x'))
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 500)
  const body = bodyOf(ctx)
  assert.equal(body.success, false)
  assert.equal(body.code, 500)
  assert.equal(body.msg, '权限检查失败')
})

test('⑥ 多角色要求命中其一即放行（roleMust("editor","admin")）', async () => {
  resetRoleStub(['editor', 'user'])
  nextCalls = 0
  const headers: Record<string, string> = {}
  const ctx = createMockCtx({ ip: '203.0.113.10' }, { requestHeaders: authHeaders('u-editor'), headers })
  await roleMust('editor', 'admin')(ctx, countingNext)
  assert.equal(nextCalls, 1, '命中 editor 即应放行')
})

test('⑦ dev 环境 + 本地回环直接放行（跳过角色检查）；dev + 非回环 IP 不放行', async () => {
  const prevEnv = process.env.NODE_ENV
  try {
    process.env.NODE_ENV = 'development'
    // 本地回环：跳过角色检查（stub 返回空角色也应放行）
    resetRoleStub([])
    const local = await runRoleMust({ ip: '127.0.0.1' })
    assert.equal(local.nextCalled, true, 'dev + 127.0.0.1 应直接放行')
    assert.equal(stubCalls, 0, 'dev 放行不应触达角色服务')

    // dev + 非回环：走正常校验（空角色 → 401 未登录分支？不——无 token；这里带有效 token 但角色不命中 → 403）
    resetRoleStub(['user'])
    const lan = await runRoleMust({ ip: '192.168.1.5' }, authHeaders('u-user'))
    assert.equal(lan.nextCalled, false, 'dev + 非回环 IP 不应放行')
    assert.equal(lan.ctx.status, 403)
  } finally {
    process.env.NODE_ENV = prevEnv
  }
})
