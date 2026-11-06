/**
 * realtime/eventBus 单测（Wave2 mu / 方案 §5 矩阵 realtime）
 *
 * 覆盖 InMemoryRealtimeEventBus 发布订阅契约（纯内存，零外呼）：
 * ① publish 无订阅者 → 正常返回事件（不炸）；
 * ② subscribe+publish：监听器收到完整事件（type/key/eventId/sequence/timestamp/data）；
 * ③ sequence 按 key 自增、跨 key 独立计数；
 * ④ 异步分发：async 监听器被 await（publish 完成时监听器已执行）；
 * ⑤ 单个监听器抛错不影响其他订阅者（publish 不 reject）；
 * ⑥ 退订（subscribe 返回的函数）后不再收到事件；同 key 多订阅者仅移除目标；
 * ⑦ close 后 publish/subscribe 抛 '实时事件总线已关闭'；
 * ⑧ realtimeEventBus 单例导出冒烟。
 *
 * 用独立新实例测试（不污染 wsGateway 使用的模块级单例）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/realtime/eventBus.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { InMemoryRealtimeEventBus, realtimeEventBus } from '../../../../apps/crossPlatformBackend/src/realtime/eventBus'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯内存事件总线，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① publish 无订阅者 → 正常返回完整事件对象', async () => {
  const bus = new InMemoryRealtimeEventBus()
  const event = await bus.publish({ key: 'user-message:u-no-listener', data: { hello: 1 } })
  assert.equal(event.type, 'event')
  assert.equal(event.key, 'user-message:u-no-listener')
  assert.match(event.eventId, /^[0-9a-f-]{36}$/, 'eventId 为 UUID 形态')
  assert.equal(event.sequence, 1, '新 key 首个事件 sequence=1')
  assert.ok(Number.isFinite(event.timestamp), 'timestamp 为有限数值')
  assert.deepEqual(event.data, { hello: 1 })
})

test('② subscribe+publish：监听器收到完整事件且 data 原样透传', async () => {
  const bus = new InMemoryRealtimeEventBus()
  const received: unknown[] = []
  bus.subscribe('pan-crawl:task:t1:progress', async (event) => {
    received.push(event)
  })
  await bus.publish({ key: 'pan-crawl:task:t1:progress', data: { phase: 'listing', pct: 42 } })
  assert.equal(received.length, 1)
  const event = received[0] as { key: string; data: { phase: string; pct: number }; type: string }
  assert.equal(event.type, 'event')
  assert.equal(event.key, 'pan-crawl:task:t1:progress')
  assert.deepEqual(event.data, { phase: 'listing', pct: 42 })
})

test('③ sequence：同 key 逐次自增；跨 key 独立计数', async () => {
  const bus = new InMemoryRealtimeEventBus()
  const e1 = await bus.publish({ key: 'k-a', data: 1 })
  const e2 = await bus.publish({ key: 'k-a', data: 2 })
  const b1 = await bus.publish({ key: 'k-b', data: 'x' })
  const e3 = await bus.publish({ key: 'k-a', data: 3 })
  assert.deepEqual([e1.sequence, e2.sequence, e3.sequence], [1, 2, 3], 'k-a 递增')
  assert.equal(b1.sequence, 1, 'k-b 独立从 1 起')
})

test('④ 异步分发：publish 会 await async 监听器执行完成', async () => {
  const bus = new InMemoryRealtimeEventBus()
  let done = false
  bus.subscribe('share-link-check:j1:finished', async () => {
    await new Promise((r) => setTimeout(r, 20))
    done = true
  })
  await bus.publish({ key: 'share-link-check:j1:finished', data: null })
  assert.equal(done, true, 'publish 返回时 async 监听器已完成')
})

test('⑤ 单个监听器抛错不影响其他订阅者（publish 正常返回）', async () => {
  const bus = new InMemoryRealtimeEventBus()
  const good: unknown[] = []
  bus.subscribe('k-err', async () => {
    throw new Error('监听器内部异常')
  })
  bus.subscribe('k-err', async (event) => {
    good.push(event)
  })
  const event = await bus.publish({ key: 'k-err', data: 'payload' }) // 不应 reject
  assert.equal(good.length, 1, '异常不阻断其他订阅者')
  assert.equal(event.sequence, 1)
})

test('⑥ 退订后不再收到；同 key 多订阅者仅移除目标；全部退订后无副作用', async () => {
  const bus = new InMemoryRealtimeEventBus()
  const a: unknown[] = []
  const b: unknown[] = []
  const offA = bus.subscribe('user-message:u1', async (e) => a.push(e))
  const offB = bus.subscribe('user-message:u1', async (e) => b.push(e))

  offA()
  await bus.publish({ key: 'user-message:u1', data: 'only-b' })
  assert.equal(a.length, 0, '退订者不再收到')
  assert.equal(b.length, 1, '其余订阅者照常')

  // 全部退订后再发：无订阅者不炸（补一个订阅者并立即退订，覆盖 key 清理路径）
  const offC = bus.subscribe('user-message:u1', async () => {
    b.push('should-not-fire')
  })
  offC()
  offB()
  await bus.publish({ key: 'user-message:u1', data: 'nobody' })
  assert.equal(b.length, 1, '全部退订后无监听器收到事件')
})

test('⑦ close 后 publish/subscribe 抛 已关闭；close 后监听器清空', async () => {
  const bus = new InMemoryRealtimeEventBus()
  let called = 0
  bus.subscribe('k-close', async () => {
    called++
  })
  await bus.close()
  await assert.rejects(() => bus.publish({ key: 'k-close', data: 1 }), /实时事件总线已关闭/)
  assert.throws(() => bus.subscribe('k-close', async () => {}), /实时事件总线已关闭/)
  assert.equal(called, 0, 'close 后不再分发')
})

test('⑧ realtimeEventBus 模块级单例导出冒烟', () => {
  assert.ok(realtimeEventBus instanceof InMemoryRealtimeEventBus)
  assert.equal(typeof realtimeEventBus.publish, 'function')
  assert.equal(typeof realtimeEventBus.subscribe, 'function')
  assert.equal(typeof realtimeEventBus.close, 'function')
})
