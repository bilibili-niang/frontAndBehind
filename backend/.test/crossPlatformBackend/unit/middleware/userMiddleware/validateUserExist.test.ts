/**
 * userMiddleware/validateUserExist 单测（Wave2 mu / 方案 §5 矩阵）
 *
 * 按 src/middleware/userMiddleware/index.ts 实际行为断言：
 * ① ctx.request.body.userId 缺失 → ctx.throw(400, '用户ID不能为空')；
 * ② userId 提供但 checkUserExists=false → 400 '用户不存在'；
 * ③ 用户存在 → next 放行（且 service 收到的就是 body.userId）。
 *
 * stub 手法：覆写 userService 实例方法 checkUserExists（遮蔽原型方法，仅测试进程内存活），
 * 不触真实库；守卫 patchNetworkGuard({allowLocal:true, allowHosts:[DATABASE_HOST]})——
 * import 链经 UserService→repository 加载 db.ts 的 fire-and-forget authenticate 放行测试库主机。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/userMiddleware/validateUserExist.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Next } from 'koa'
import log4js from 'log4js'
import { validateUserExist } from '../../../../../apps/crossPlatformBackend/src/middleware/userMiddleware'
import { userService } from '../../../../../apps/crossPlatformBackend/src/service/UserService'
import { patchNetworkGuard, restoreNetworkGuard } from '../../../helpers/no-network'
import { createMockCtx } from '../../../helpers/ctx'

// 网络零外呼守卫（方案 §6）
before(() => {
  const dbHosts = process.env.DATABASE_HOST ? [process.env.DATABASE_HOST] : []
  patchNetworkGuard({ allowLocal: true, allowHosts: dbHosts })
})
after(() => restoreNetworkGuard())

// 收尾关闭 log4js 文件流（UserService import log4j，防测试进程挂起）
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** checkUserExists stub：原实例方法保存/恢复 */
const originalCheckUserExists = (userService as unknown as { checkUserExists: unknown }).checkUserExists
let stubExists = false
let stubSeenIds: string[] = []

function resetUserStub(exists: boolean): void {
  stubExists = exists
  stubSeenIds = []
  ;(userService as unknown as { checkUserExists: unknown }).checkUserExists = async (id: string) => {
    stubSeenIds.push(id)
    return stubExists
  }
}

after(() => {
  ;(userService as unknown as { checkUserExists: unknown }).checkUserExists = originalCheckUserExists
})

let nextCalls = 0
const countingNext: Next = async () => {
  nextCalls++
}

/** 跑一次 validateUserExist；requestBody 会落到 ctx.request.body */
async function run(requestBody: unknown) {
  nextCalls = 0
  const ctx = createMockCtx({}, { requestBody })
  await validateUserExist(ctx, countingNext)
  return { ctx, nextCalled: nextCalls > 0 }
}

test('① body 无 userId → ctx.throw(400, 用户ID不能为空)，不触达 service', async () => {
  resetUserStub(true)
  await assert.rejects(
    run({ userName: 'no-id' }),
    (err: unknown) => {
      const e = err as Error & { status?: number }
      return e.status === 400 && e.message === '用户ID不能为空'
    },
    '缺 userId 应抛 400'
  )
  assert.deepEqual(stubSeenIds, [], '缺 userId 不应触达 UserService')
})

test('② userId 提供但用户不存在 → 400 用户不存在', async () => {
  resetUserStub(false)
  await assert.rejects(
    run({ userId: 'u-gone' }),
    (err: unknown) => {
      const e = err as Error & { status?: number }
      return e.status === 400 && e.message === '用户不存在'
    }
  )
  assert.deepEqual(stubSeenIds, ['u-gone'])
})

test('③ 用户存在 → next 放行且 service 收到 body.userId 原值', async () => {
  resetUserStub(true)
  const res = await run({ userId: 'u-1001' })
  assert.equal(res.nextCalled, true, '用户存在应放行')
  assert.deepEqual(stubSeenIds, ['u-1001'])
})
