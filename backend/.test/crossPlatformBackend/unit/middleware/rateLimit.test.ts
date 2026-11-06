import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Context, Next } from 'koa'
import log4js from 'log4js'
import { registerRateLimit } from '@/middleware/rateLimit'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：无 REDIS_URL 内存限流器全程不应触网
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/**
 * 限流中间件单测（商业化技术升级步骤 8 自测）
 * 运行环境无 REDIS_URL（.env.development 未配置）→ 只建内存限流器（RateLimiterMemory）
 * 对外契约：max 用尽后第 max+1 次请求 429 + Retry-After 头 + ctxBody({ success:false, code:429, data:{retryAfter} })
 */

// 收尾关闭 log4js 文件流，避免测试进程挂起
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** 构造 mock Koa ctx（仅限流中间件用到的字段） */
function createMockCtx(ip: string): { ctx: Context; headers: Record<string, string> } {
  const headers: Record<string, string> = {}
  const ctx = {
    ip,
    request: { ip },
    status: 200,
    set: (key: string, value: string) => {
      headers[key] = value
    },
    body: null as unknown
  }
  return { ctx: ctx as unknown as Context, headers }
}

const noopNext: Next = async () => {}

interface RunResult {
  status: number
  headers: Record<string, string>
  body: unknown
}

/** 对指定 IP 跑一次中间件并回传状态/头/响应体 */
async function runOnce(middleware: (ctx: Context, next: Next) => Promise<void>, ip: string): Promise<RunResult> {
  const { ctx, headers } = createMockCtx(ip)
  await middleware(ctx, noopNext)
  return { status: ctx.status, headers, body: ctx.body }
}

test('内存限流：max=5 前 5 次放行，第 6 次 429 且 Retry-After >= 1', async () => {
  const middleware = registerRateLimit({ windowMs: 60 * 1000, max: 5, message: '测试限流' })

  // 前 5 次：放行（未进入 429 分支，body 保持 null）
  for (let i = 0; i < 5; i++) {
    const res = await runOnce(middleware, '10.0.0.1')
    assert.equal(res.status, 200, `第 ${i + 1} 次请求应放行`)
    assert.equal(res.body, null, `第 ${i + 1} 次请求不应返回 429 响应体`)
    assert.equal(res.headers['Retry-After'], undefined)
  }

  // 第 6 次：429 + 契约响应体
  const blocked = await runOnce(middleware, '10.0.0.1')
  assert.equal(blocked.status, 429)

  const body = blocked.body as { success: boolean; code: number; msg: string; data: { retryAfter: number } }
  assert.equal(body.success, false)
  assert.equal(body.code, 429)
  assert.equal(body.msg, '测试限流')
  assert.equal(typeof body.data.retryAfter, 'number')
  assert.ok(body.data.retryAfter >= 1, 'body.data.retryAfter 应 >= 1')

  assert.equal(typeof blocked.headers['Retry-After'], 'string')
  assert.ok(Number(blocked.headers['Retry-After']) >= 1, 'Retry-After 头应 >= 1')
})

test('不同 IP 互不影响：A IP 超限后 B IP 首次请求仍放行', async () => {
  const middleware = registerRateLimit({ windowMs: 60 * 1000, max: 2, message: '测试限流' })

  // IP A：2 次放行 + 第 3 次 429
  assert.equal((await runOnce(middleware, '10.0.0.2')).status, 200)
  assert.equal((await runOnce(middleware, '10.0.0.2')).status, 200)
  assert.equal((await runOnce(middleware, '10.0.0.2')).status, 429)

  // IP B：独立计数，首次请求不受 A 影响
  assert.equal((await runOnce(middleware, '10.0.0.3')).status, 200)
})

test('极短窗口（200ms）：窗口滑动/翻新后放行', async () => {
  const middleware = registerRateLimit({ windowMs: 200, max: 1, message: '测试限流' })

  // 窗口内：第 1 次放行，第 2 次 429
  assert.equal((await runOnce(middleware, '10.0.0.4')).status, 200)
  assert.equal((await runOnce(middleware, '10.0.0.4')).status, 429)

  // 等待窗口过期（200ms + 余量）
  await new Promise((resolve) => setTimeout(resolve, 300))

  // 新窗口：重新放行
  assert.equal((await runOnce(middleware, '10.0.0.4')).status, 200, '窗口过期后应重新放行')
})

test('默认配置：不传 customConfig 时使用 max=5/windowMs=60s 默认值', async () => {
  const middleware = registerRateLimit()

  for (let i = 0; i < 5; i++) {
    assert.equal((await runOnce(middleware, '10.0.0.5')).status, 200)
  }
  const blocked = await runOnce(middleware, '10.0.0.5')
  assert.equal(blocked.status, 429)

  const body = blocked.body as { msg: string }
  assert.equal(body.msg, '注册过于频繁，请 1 分钟后再试', '默认 message 应与旧实现一致')
})
