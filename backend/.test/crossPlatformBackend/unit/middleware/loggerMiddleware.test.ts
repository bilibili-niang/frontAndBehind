/**
 * loggerMiddleware 单测（Wave2 mu / 方案 §5 矩阵）
 *
 * 按 src/middleware/loggerMiddleware.ts 实际行为断言（log4js 走真实实例——
 * 写 src/logs/detail.log 文件为运行时副作用，与现有 metrics/rateLimit 测试同款接受；
 * 任务口径：断言 next 调用、错误传播与不抛错）：
 * ① 正常请求：next 被调用、不抛错、ctx 状态不被篡改；
 * ② 异常请求：next 抛错 → 中间件原样再抛（不吞错，交由上层错误中间件处理）；
 * ③ 慢请求（>1000ms SLOW_REQUEST_MS）：走 warn 分支但不炸、状态码正常；
 * ④ IP 提取兜底链：request.ip 缺失时回退 ctx.ip（x-forwarded-for/x-real-ip 需 ctx.get 支持，
 *    mock ctx 天然提供，验证取值路径不炸即可——真实日志内容走 log4js 文件，不在此断言）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/loggerMiddleware.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Context, Next } from 'koa'
import log4js from 'log4js'
import { loggerMiddleware } from '../../../../apps/crossPlatformBackend/src/middleware/loggerMiddleware'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import { createMockCtx } from '../../helpers/ctx'

// 网络零外呼守卫（方案 §6）：日志中间件无外呼路径，守卫兜底
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// 收尾关闭 log4js 文件流，避免测试进程挂起（cache/rateLimit 测试同款收尾）
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('① 正常请求：next 被调用一次、中间件不抛错、响应状态不被篡改', async () => {
  let nextCalls = 0
  const next: Next = async () => {
    nextCalls++
  }
  const ctx = createMockCtx({ method: 'GET', path: '/api/ping' })
  ctx.status = 200
  await loggerMiddleware(ctx, next)
  assert.equal(nextCalls, 1, 'next 应被调用且仅一次')
  assert.equal(ctx.status, 200, '中间件不应改写业务状态码')
})

test('② 异常请求：next 抛出的错误被原样再抛（不吞错）', async () => {
  const boom = new Error('业务爆炸')
  const failingNext: Next = async () => {
    throw boom
  }
  const ctx = createMockCtx({ method: 'POST', path: '/api/boom' })
  await assert.rejects(
    () => loggerMiddleware(ctx, failingNext),
    (err: unknown) => err === boom,
    '应原样传播同一错误对象'
  )
})

test('③ 慢请求（>1000ms）走 warn 分支：不炸、next 正常、耗时后放行', async () => {
  let nextCalls = 0
  const slowNext: Next = async () => {
    await sleep(1010) // 越过 SLOW_REQUEST_MS=1000 阈值 → 触发慢请求 warn
    nextCalls++
  }
  const ctx = createMockCtx({ method: 'GET', path: '/api/slow' })
  await loggerMiddleware(ctx, slowNext)
  assert.equal(nextCalls, 1)
  assert.equal(ctx.status, 200)
})

test('④ ip 提取兜底：request.ip 缺失时经 x-forwarded-for 回退不炸（next 照常）', async () => {
  let nextCalls = 0
  const next: Next = async () => {
    nextCalls++
  }
  // request.ip 覆盖为空串（falsy）→ 走 ctx.get('x-forwarded-for') 分支
  const ctx = createMockCtx(
    { ip: '10.1.2.3', request: { ip: '', headers: { 'x-forwarded-for': '8.8.4.4' }, get: (k: string) => (k === 'x-forwarded-for' ? '8.8.4.4' : undefined) } },
    {}
  )
  await loggerMiddleware(ctx, next)
  assert.equal(nextCalls, 1, 'ip 提取任意分支均不应中断管线')
})
