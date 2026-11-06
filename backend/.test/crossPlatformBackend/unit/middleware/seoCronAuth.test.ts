/**
 * seoCronAuth 单测（Wave2 mu / 方案 §5 矩阵）
 *
 * 按 src/middleware/seoCronAuth.ts 实际行为断言鉴权/放行分支：
 * ① 服务端 SEO_PUSH_SECRET 未配置 → 50002 配置错误（不放行）；
 * ② X-Secret 缺失 → 40302；
 * ③ X-Secret 不匹配 → 40302；
 * ④ X-Secret 匹配 → next 放行；
 * ⑤ 大小写兼容（x-secret / X-Secret 两种写法）；
 * ⑥ 响应体不泄露服务端 secret 值（安全底线）。
 *
 * 纯内存：仅操作 process.env.SEO_PUSH_SECRET 与 mock ctx，全程零外呼（守卫兜底）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/seoCronAuth.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Next } from 'koa'
import { seoCronAuth } from '../../../../apps/crossPlatformBackend/src/middleware/seoCronAuth'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import { createMockCtx } from '../../helpers/ctx'

// 网络零外呼守卫（方案 §6）：纯内存测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

const SECRET = 'unit-test-secret-3f8a'
let nextCalls = 0
const countingNext: Next = async () => {
  nextCalls++
}

/** 跑一次 seoCronAuth；envSecret 为 null 时删除 SEO_PUSH_SECRET */
async function run(envSecret: string | null, requestHeaders: Record<string, string> = {}) {
  nextCalls = 0
  const prev = process.env.SEO_PUSH_SECRET
  if (envSecret === null) delete process.env.SEO_PUSH_SECRET
  else process.env.SEO_PUSH_SECRET = envSecret
  try {
    const headers: Record<string, string> = {}
    const ctx = createMockCtx({}, { requestHeaders, headers })
    await seoCronAuth(ctx, countingNext)
    return { ctx, nextCalled: nextCalls > 0, body: ctx.body as { code?: number; success?: boolean; msg?: string } }
  } finally {
    if (prev === undefined) delete process.env.SEO_PUSH_SECRET
    else process.env.SEO_PUSH_SECRET = prev
  }
}

test('① 服务端未配置 SEO_PUSH_SECRET → 50002 配置错误且不放行（即使 X-Secret 正确）', async () => {
  const res = await run(null, { 'x-secret': SECRET })
  assert.equal(res.nextCalled, false, '配置缺失属于服务端错误，不应放行')
  assert.equal(res.body.success, false)
  assert.equal(res.body.code, 50002)
  assert.equal(res.body.msg, '服务端 SEO_PUSH_SECRET 未配置')
})

test('② X-Secret 缺失 → 40302 鉴权失败', async () => {
  const res = await run(SECRET)
  assert.equal(res.nextCalled, false)
  assert.equal(res.body.success, false)
  assert.equal(res.body.code, 40302)
  assert.equal(res.body.msg, 'X-Secret 缺失或不匹配')
})

test('③ X-Secret 不匹配 → 40302 鉴权失败', async () => {
  const res = await run(SECRET, { 'x-secret': 'wrong-secret' })
  assert.equal(res.nextCalled, false)
  assert.equal(res.body.code, 40302)
  assert.equal(res.body.msg, 'X-Secret 缺失或不匹配')
})

test('④ X-Secret 严格匹配 → next 放行且不写响应体', async () => {
  const res = await run(SECRET, { 'x-secret': SECRET })
  assert.equal(res.nextCalled, true, '匹配应放行')
  assert.equal(res.body, undefined, '放行路径不应写响应体')
})

test('⑤ 头名大小写兼容：X-Secret 原样写法同样可过（中间件双写法兜底）', async () => {
  const res = await run(SECRET, { 'X-Secret': SECRET })
  assert.equal(res.nextCalled, true)
})

test('⑥ 响应体不泄露服务端 secret 值（失败分支消息与 data 均无 secret）', async () => {
  const res = await run(SECRET, { 'x-secret': 'nope' })
  assert.ok(!JSON.stringify(res.body ?? {}).includes(SECRET), '响应体不得包含 secret 明文')
})
