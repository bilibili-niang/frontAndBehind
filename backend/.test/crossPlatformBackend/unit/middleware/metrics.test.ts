/**
 * src/middleware/metrics.ts 单元测试
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/middleware/metrics.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import type { Context } from 'koa'
import {
  metricsMiddleware,
  metricsRegistry,
  httpRequestDurationSeconds
} from '../../../../apps/crossPlatformBackend/src/middleware/metrics'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：本地 EventEmitter 事件流，全程不应触网
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/** 构造最小可用 ctx（res 用 EventEmitter 模拟，支持 'finish' 监听） */
const makeCtx = (overrides: Record<string, unknown> = {}): Context => {
  const res = new EventEmitter()
  return {
    method: 'GET',
    status: 200,
    res,
    _matchedRoute: undefined,
    ...overrides
  } as unknown as Context
}

/** 读取 http_requests_total 指定 label 组合的当前值 */
const readCounter = async (labels: { method: string; route: string; code: string }): Promise<number> => {
  const metric = metricsRegistry.getSingleMetric('http_requests_total')
  const result = await (metric as any).get()
  const hit = result.values.find(
    (v: any) => v.labels.method === labels.method && v.labels.route === labels.route && v.labels.code === labels.code
  )
  return hit ? hit.value : 0
}

test('正常响应 → counter +1，route label 用路由模板；finish 兜底不重复计数', async () => {
  const labels = { method: 'GET', route: '/share/detail/:id', code: '200' }
  const before = await readCounter(labels)
  const ctx = makeCtx({ _matchedRoute: '/share/detail/:id' })
  await metricsMiddleware(ctx, async () => {
    ctx.status = 200
  })
  assert.equal(await readCounter(labels), before + 1)
  // 'finish' 事件兜底触发不得二次计数
  ;(ctx.res as EventEmitter).emit('finish')
  assert.equal(await readCounter(labels), before + 1)
})

test('未匹配路由 → route label 统一 unmatched（防基数爆炸）', async () => {
  const labels = { method: 'GET', route: 'unmatched', code: '404' }
  const before = await readCounter(labels)
  const ctx = makeCtx() // 无 _matchedRoute
  await metricsMiddleware(ctx, async () => {
    ctx.status = 404
  })
  assert.equal(await readCounter(labels), before + 1)
})

test('动态 id 请求的 route label 是模板路由，不含原样路径', async () => {
  const ctx = makeCtx({ _matchedRoute: '/share/detail/:id' })
  ;(ctx as any).path = '/api/share/detail/9527' // 原样路径不应出现在任何 label 中
  await metricsMiddleware(ctx, async () => {
    ctx.status = 200
  })
  const result = await (metricsRegistry.getSingleMetric('http_requests_total') as any).get()
  const rawPathHit = result.values.some((v: any) => v.labels.route === '/api/share/detail/9527')
  assert.equal(rawPathHit, false)
})

test('next 抛错 → finish 兜底计入一次（取 onError 写入后的最终 status）', async () => {
  const labels = { method: 'POST', route: 'unmatched', code: '500' }
  const before = await readCounter(labels)
  const ctx = makeCtx({ method: 'POST' })
  await assert.rejects(
    () =>
      metricsMiddleware(ctx, async () => {
        throw new Error('boom')
      }),
    /boom/
  )
  // 抛错瞬间（最终状态码未定）不抢记
  assert.equal(await readCounter(labels), before)
  // 模拟 onError 写完响应：status 终值确定后 finish 触发 → 计入
  ctx.status = 500
  ;(ctx.res as EventEmitter).emit('finish')
  assert.equal(await readCounter(labels), before + 1)
  // finish 重复触发不得二次计数
  ;(ctx.res as EventEmitter).emit('finish')
  assert.equal(await readCounter(labels), before + 1)
})

test('histogram：请求后记录耗时样本（含 count ≥ 1）', async () => {
  const ctx = makeCtx({ _matchedRoute: '/share/detail/:id' })
  await metricsMiddleware(ctx, async () => {
    ctx.status = 200
  })
  const hist = await httpRequestDurationSeconds.get()
  // prom-client histogram.get() 返回扁平条目：_bucket（含 le）/ _sum / _count，labels 含 method/route/code
  const countEntry = hist.values.find(
    (v: any) => String(v.metricName).endsWith('_count') && v.labels && v.labels.route === '/share/detail/:id'
  )
  assert.ok(countEntry, 'histogram 应存在该路由的 count 样本')
  assert.ok(countEntry.value >= 1, 'count 样本应 ≥ 1')
})
