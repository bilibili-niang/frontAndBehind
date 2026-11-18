/**
 * permission/permMust 单测（权限体系重建 2026-11-18，需求文档 §5.2 矩阵）
 *
 * 覆盖（按 src/middleware/permission/index.ts 实际行为）：
 * ① 有效 token + 权限码命中 → next 放行；
 * ② 有效 token + 无该权限码 → 403，msg 含所需权限码；
 * ③ 无 token → 401 未登录或登录已过期（不触达权限服务）；
 * ④ 伪造 token（解析失败）→ 401（不触达权限服务）；
 * ⑤ admin 超管短路（isSuperAdmin=true）→ 放行，不查权限码并集；
 * ⑥ 权限码未入树（permissionCodeExists=false）→ 仍 403（安全失败，error 日志告警）；
 * ⑦ 权限服务异常 → 500 权限检查失败；
 * ⑧ 返回的中间件挂 permCode 属性（收集器扫描标记，§5.1）；
 * ⑨ dev 环境 + 本地回环直接放行；dev + 非回环不放行。
 *
 * stub 手法：覆写 roleService 实例方法（遮蔽原型方法，仅测试进程内存活），不触真实库；
 * 守卫 patchNetworkGuard 放行测试库主机、其余外呼照拦（与 roleMust.test.ts 同款）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/permission/permMust.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Context, Next } from 'koa'
import log4js from 'log4js'
import { permMust } from '../../../../../apps/crossPlatformBackend/src/middleware/permission'
import { roleService } from '../../../../../apps/crossPlatformBackend/src/service/PermissionService'
import { jwtEncryption } from '../../../../../apps/crossPlatformBackend/src/utils'
import { patchNetworkGuard, restoreNetworkGuard } from '../../../helpers/no-network'
import { createMockCtx } from '../../../helpers/ctx'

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

// ---- roleService stub（isSuperAdmin / getUserPermissionCodes / permissionCodeExists）----
type Svc = {
  isSuperAdmin: unknown
  getUserPermissionCodes: unknown
  permissionCodeExists: unknown
}
const originals: Svc = {
  isSuperAdmin: (roleService as Svc).isSuperAdmin,
  getUserPermissionCodes: (roleService as Svc).getUserPermissionCodes,
  permissionCodeExists: (roleService as Svc).permissionCodeExists
}

let stubSuperAdmin = false
let stubCodes: string[] = []
let stubCodeExists = true
let stubShouldThrow = false
let codesCalls = 0

function resetStub(opts?: { superAdmin?: boolean; codes?: string[]; codeExists?: boolean; shouldThrow?: boolean }) {
  stubSuperAdmin = opts?.superAdmin ?? false
  stubCodes = opts?.codes ?? []
  stubCodeExists = opts?.codeExists ?? true
  stubShouldThrow = opts?.shouldThrow ?? false
  codesCalls = 0
  ;(roleService as Svc).isSuperAdmin = async () => {
    if (stubShouldThrow) throw new Error('db down')
    return stubSuperAdmin
  }
  ;(roleService as Svc).getUserPermissionCodes = async () => {
    codesCalls++
    if (stubShouldThrow) throw new Error('db down')
    return stubCodes
  }
  ;(roleService as Svc).permissionCodeExists = async () => stubCodeExists
}

after(() => {
  Object.assign(roleService as Svc, originals)
})

let nextCalls = 0
const countingNext: Next = async () => {
  nextCalls++
}

const signToken = (id: string) => jwtEncryption({ id, userName: 'tester' }, undefined, '5m')
const authHeaders = (id: string) => ({ authorization: `Bearer ${signToken(id)}` })

async function runPermMust(code: string, overrides: Record<string, unknown> = {}, requestHeaders: Record<string, string> = {}) {
  nextCalls = 0
  const headers: Record<string, string> = {}
  const ctx = createMockCtx(overrides, { requestHeaders, headers })
  const middleware = permMust(code)
  await middleware(ctx, countingNext)
  return { ctx, nextCalled: nextCalls > 0 }
}

const bodyOf = (ctx: Context) => ctx.body as { code?: number; success?: boolean; msg?: string }

test('① 有效 token + 权限码命中 → next 放行', async () => {
  resetStub({ superAdmin: false, codes: ['user:create', 'user:list'] })
  const { ctx, nextCalled } = await runPermMust('user:create', { ip: '203.0.113.10' }, authHeaders('u1'))
  assert.equal(nextCalled, true, '权限码命中应放行')
  assert.equal(ctx.status, 200)
  assert.equal(codesCalls, 1)
})

test('② 有效 token + 无该权限码 → 403 且 msg 含权限码', async () => {
  resetStub({ superAdmin: false, codes: ['user:list'] })
  const { ctx, nextCalled } = await runPermMust('user:create', { ip: '203.0.113.10' }, authHeaders('u1'))
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 403)
  const body = bodyOf(ctx)
  assert.equal(body.success, false)
  assert.equal(body.code, 403)
  assert.equal(body.msg, '权限不足，需要权限: user:create')
})

test('③ 无 token → 401（不触达权限服务）', async () => {
  resetStub({ superAdmin: true })
  const { ctx, nextCalled } = await runPermMust('user:create', { ip: '203.0.113.10' })
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  assert.equal(bodyOf(ctx).msg, '未登录或登录已过期')
  assert.equal(codesCalls, 0)
})

test('④ 伪造 token → 401（不触达权限服务）', async () => {
  resetStub({ superAdmin: true })
  const { ctx, nextCalled } = await runPermMust(
    'user:create',
    { ip: '203.0.113.10' },
    { authorization: 'Bearer totally-forged' }
  )
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 401)
  assert.equal(codesCalls, 0)
})

test('⑤ admin 超管短路 → 放行且不查权限码并集', async () => {
  resetStub({ superAdmin: true, codes: [] })
  const { ctx, nextCalled } = await runPermMust('any:code', { ip: '203.0.113.10' }, authHeaders('u-admin'))
  assert.equal(nextCalled, true, '超管应放行')
  assert.equal(ctx.status, 200)
  assert.equal(codesCalls, 0, '短路不应查权限码并集')
})

test('⑥ 权限码未入树 → 仍 403 安全失败（配置漂移分支）', async () => {
  resetStub({ superAdmin: false, codes: ['other:code'], codeExists: false })
  const { ctx, nextCalled } = await runPermMust('user:create', { ip: '203.0.113.10' }, authHeaders('u1'))
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 403)
  assert.equal(bodyOf(ctx).msg, '权限不足，需要权限: user:create')
})

test('⑦ 权限服务异常 → 500 权限检查失败', async () => {
  resetStub({ shouldThrow: true })
  const { ctx, nextCalled } = await runPermMust('user:create', { ip: '203.0.113.10' }, authHeaders('u1'))
  assert.equal(nextCalled, false)
  assert.equal(ctx.status, 500)
  assert.equal(bodyOf(ctx).msg, '权限检查失败')
})

test('⑧ permMust 返回的中间件挂 permCode 属性（收集器扫描标记）', () => {
  const mw = permMust('share:export') as unknown as { permCode?: string }
  assert.equal(mw.permCode, 'share:export')
})

test('⑨ dev 环境 + 本地回环直接放行；dev + 非回环不放行', async () => {
  const prevEnv = process.env.NODE_ENV
  try {
    process.env.NODE_ENV = 'development'
    resetStub({ superAdmin: false, codes: [] })
    const local = await runPermMust('user:create', { ip: '127.0.0.1' })
    assert.equal(local.nextCalled, true, 'dev + 127.0.0.1 应直接放行')

    resetStub({ superAdmin: false, codes: ['user:list'] })
    const lan = await runPermMust('user:create', { ip: '192.168.1.5' }, authHeaders('u1'))
    assert.equal(lan.nextCalled, false, 'dev + 非回环 IP 不应放行')
    assert.equal(lan.ctx.status, 403)
  } finally {
    process.env.NODE_ENV = prevEnv
  }
})
