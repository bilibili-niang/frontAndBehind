/**
 * landingSummary 快照缺失兜底缓存（SWR）单元测试
 *
 * 背景：2026-11-20 landingSummary 改为只读 cron_config 物化快照；但生产 dataClean
 * 走工作流版（内置版已停用），工作流 #19 漏了「刷新快照」节点，导致快照恒缺失，
 * 每次 /api/share/platforms 都现场跑 countPlatformGroups 全表统计 ~8s。
 * 修复：快照读取失败/缺失时，用进程内 SWR 缓存兜底（TTL 内直返、过期后台重算先返旧值、
 * 冷启动并发去重），保证同一时刻只有一次慢查询。
 *
 * 手法：纯逻辑直测（零 stub/DB/网络——模块只依赖 clock 注入与计算回调）。
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * 单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/LandingCache.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  createLandingCache,
  parseLandingSnapshot,
  type LandingPayload,
  type LandingCacheClock
} from '../../../../apps/crossPlatformBackend/src/service/Share/shared/landingCache'

const payload = (n: number): LandingPayload => ({
  stats: { totalShares: n, platformCount: n, movieCount: n },
  platforms: [{ platform: 'QUARK', count: n }]
})

/** 可控时钟：advance 只推进 now，不自动触发任何回调 */
function fakeClock(start = 0): LandingCacheClock & { advance: (ms: number) => void } {
  let now = start
  return { now: () => now, advance: (ms) => { now += ms } }
}

const flush = () => new Promise<void>((r) => setImmediate(r))

test('① 快照缺失时：冷启动同步算一次，TTL 内后续请求直返同一份、不再触发计算', async () => {
  const clock = fakeClock()
  const cache = createLandingCache(clock, 5 * 60 * 1000)
  let computeCalls = 0
  const compute = async () => { computeCalls += 1; return payload(computeCalls) }

  const a = await cache.getOrCompute(compute)
  const b = await cache.getOrCompute(compute)
  const c = await cache.getOrCompute(compute)

  assert.deepEqual(a, payload(1))
  assert.strictEqual(b, a, 'TTL 内返回同一对象引用（零重算）')
  assert.strictEqual(c, a)
  assert.equal(computeCalls, 1, '三次请求只触发一次现场计算')
})

test('② 冷启动并发：N 个请求共享同一次计算，不产生 N 次全表扫描', async () => {
  const clock = fakeClock()
  const cache = createLandingCache(clock, 5 * 60 * 1000)
  let computeCalls = 0
  let resolveCompute!: (v: LandingPayload) => void
  const compute = () => {
    computeCalls++
    return new Promise<LandingPayload>((r) => { resolveCompute = r })
  }

  const pending = [cache.getOrCompute(compute), cache.getOrCompute(compute), cache.getOrCompute(compute)]
  assert.equal(computeCalls, 1, '并发请求共享同一次 in-flight 计算')
  resolveCompute(payload(42))
  const results = await Promise.all(pending)

  assert.equal(computeCalls, 1)
  results.forEach((r) => assert.deepEqual(r, payload(42)))
})

test('③ TTL 过期：先返旧值并后台重算，用户请求不等待慢查询', async () => {
  const clock = fakeClock()
  const cache = createLandingCache(clock, 1000)
  const first = await cache.getOrCompute(async () => payload(1))
  assert.deepEqual(first, payload(1))

  // 过期后的重算用可控 Promise：未 resolve 时请求也应立即拿到旧值
  let resolveRefresh!: (v: LandingPayload) => void
  let refreshStarted = false
  const slowCompute = () => {
    refreshStarted = true
    return new Promise<LandingPayload>((r) => { resolveRefresh = r })
  }

  clock.advance(1001)
  const stale = await cache.getOrCompute(slowCompute)
  assert.deepEqual(stale, first, '过期后先返回旧值')
  assert.equal(refreshStarted, true, '后台重算已启动')

  resolveRefresh(payload(2))
  await flush()

  const fresh = await cache.getOrCompute(async () => payload(3))
  assert.deepEqual(fresh, payload(2), '后续请求拿到后台重算的新值')
})

test('④ 后台重算失败：保留旧值，下个请求可重试', async () => {
  const clock = fakeClock()
  const cache = createLandingCache(clock, 1000)
  const first = await cache.getOrCompute(async () => payload(1))

  let rejectRefresh!: (e: Error) => void
  const failingCompute = () => new Promise<LandingPayload>((_, rej) => { rejectRefresh = rej })

  clock.advance(1001)
  const stale = await cache.getOrCompute(failingCompute)
  assert.deepEqual(stale, first, '重算未完成时仍返回旧值')

  rejectRefresh(new Error('DB down'))
  await flush()

  const after = await cache.getOrCompute(async () => payload(2))
  assert.deepEqual(after, payload(1), '失败后本次仍返回旧值')
  clock.advance(1001)
  const recovered = await cache.getOrCompute(async () => payload(3))
  await flush()
  const final = await cache.getOrCompute(async () => payload(4))
  assert.deepEqual(final, payload(3), '失败后重试成功并恢复新值')
})

test('⑤ 显式失效：旧值继续服务，下次请求拉起后台重算', async () => {
  const clock = fakeClock()
  const cache = createLandingCache(clock, 5 * 60 * 1000)
  const first = await cache.getOrCompute(async () => payload(1))

  cache.invalidate()
  const served = await cache.getOrCompute(async () => payload(2))
  assert.deepEqual(served, first, '失效后先返旧值')

  await flush()
  const fresh = await cache.getOrCompute(async () => payload(3))
  assert.deepEqual(fresh, payload(2))
})

test('⑥ 快照解析：getJson 已解析的对象与历史 JSON 字符串都能命中', () => {
  assert.deepEqual(parseLandingSnapshot(payload(7)), payload(7))
  assert.deepEqual(parseLandingSnapshot(JSON.stringify(payload(8))), payload(8))
})

test('⑦ 快照解析：旧 schema（缺 platformCount）与脏数据判为缺失，交由 SWR 重算', () => {
  const legacy = { stats: { totalShares: 9, movieCount: 3 }, platforms: [{ platform: 'QUARK', count: 9 }] }
  assert.equal(parseLandingSnapshot(legacy), null, '旧 schema 不命中')
  assert.equal(parseLandingSnapshot(JSON.stringify(legacy)), null)
  assert.equal(parseLandingSnapshot('{ not json'), null)
  assert.equal(parseLandingSnapshot({ ...payload(1), platforms: 'oops' }), null)
  assert.equal(parseLandingSnapshot(null), null)
})
