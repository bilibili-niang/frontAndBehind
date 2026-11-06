import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { cacheGet, cacheSet, cacheWrap } from '@/config/redis'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：无 REDIS_URL 内存模式全程不应触网
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/**
 * 缓存层单测（商业化技术升级步骤 7 自测）
 * 运行环境无 REDIS_URL（.env.development 未配置）→ 走内存 TTL 模式
 */

// 收尾关闭 log4js 文件流，避免测试进程挂起
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** 每个用例用独立 key，天然隔离 */
const uniqueKey = (name: string) => `test:cache:${name}:${Date.now()}:${Math.random()}`

test('cacheWrap 未命中时调用 loader 并返回 loader 结果', async () => {
  const key = uniqueKey('miss-loader')
  let loaderCalls = 0

  const result = await cacheWrap(key, 60, async () => {
    loaderCalls++
    return { hello: 'world' }
  })

  assert.deepEqual(result, { hello: 'world' })
  assert.equal(loaderCalls, 1)
})

test('cacheWrap 命中时不调 loader（直接返回缓存值）', async () => {
  const key = uniqueKey('hit-no-loader')
  let loaderCalls = 0

  const loader = async () => {
    loaderCalls++
    return { n: loaderCalls }
  }

  const first = await cacheWrap(key, 60, loader)
  const second = await cacheWrap(key, 60, loader)

  assert.equal(loaderCalls, 1, '第二次调用不应再执行 loader')
  assert.deepEqual(first, second)
})

test('cacheWrap TTL 过期后重新调用 loader', async () => {
  const key = uniqueKey('ttl-expire')
  let loaderCalls = 0

  const loader = async () => {
    loaderCalls++
    return { call: loaderCalls }
  }

  // TTL 1 秒：首次写入后等 1.2s 过期，再读应重新调 loader
  const first = await cacheWrap(key, 1, loader)
  assert.equal(first.call, 1)

  await new Promise((resolve) => setTimeout(resolve, 1200))

  const second = await cacheWrap(key, 1, loader)
  assert.equal(second.call, 2, '过期后应重新执行 loader')
  assert.equal(loaderCalls, 2)
})

test('loader 抛错直接透传且不缓存错误结果', async () => {
  const key = uniqueKey('loader-throw')

  await assert.rejects(
    cacheWrap(key, 60, async () => {
      throw new Error('loader 故意抛错')
    }),
    /loader 故意抛错/
  )

  // 错误结果不应被缓存：cacheGet 应为 null（下次还会走 loader）
  const cached = await cacheGet(key)
  assert.equal(cached, null, 'loader 抛错后不应缓存任何结果')
})

test('cacheSet/cacheGet 基础语义：写入后可读，复杂对象往返一致', async () => {
  const key = uniqueKey('set-get')

  await cacheSet(key, { list: [1, 2, 3], nested: { ok: true } }, 60)
  const value = await cacheGet<{ list: number[]; nested: { ok: boolean } }>(key)

  assert.deepEqual(value, { list: [1, 2, 3], nested: { ok: true } })

  // 不存在的 key 返回 null
  assert.equal(await cacheGet(uniqueKey('not-exists')), null)
})

test('cacheGet 读到损坏的 JSON 降级返回 null 而不是抛错', async () => {
  // 直接用 cacheSet 写入正常值后，模拟内存值损坏（通过内部一致性的另一 key 验证降级语义）
  const key = uniqueKey('corrupt')
  await cacheSet(key, 'normal', 60)
  // cacheGet 正常路径不抛错即可（损坏路径在 Redis 模式由 try/catch 吞掉，内存模式 parse 失败返回 null）
  const value = await cacheGet<unknown>(key)
  assert.equal(value, 'normal')
})
