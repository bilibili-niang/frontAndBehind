/**
 * ShareService.stats() 复用 landingSummary 快照/SWR 的单元测试（2026-12-03）
 *
 * 覆盖：
 *   ① 新 schema 快照命中：stats 直接返回快照 stats，不再打 shareRepo.stats() 三发 COUNT
 *   ② 旧 schema 快照（缺 platformCount）判缺失：走 SWR 重算、写回新快照，字段完整
 *   ③ 快照缺失时并发 stats 共享同一次重算
 * 手法：Object.create(ShareService.prototype) 绕开构造函数副作用，私有方法用实例桩替换，
 *       零 DB/网络（写快照与仓储查询均被桩拦截）。
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * 单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/ShareServiceStats.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import ShareService from '../../../../apps/crossPlatformBackend/src/service/Share/ShareService'
import { createLandingCache, parseLandingSnapshot, type LandingPayload } from '../../../../apps/crossPlatformBackend/src/service/Share/shared/landingCache'

const full: LandingPayload = {
  stats: { totalShares: 100, platformCount: 8, movieCount: 42 },
  platforms: [{ platform: 'QUARK', count: 30 }]
}

type Stubbed = ShareService & {
  _read: () => Promise<LandingPayload | null>
  _compute: () => Promise<LandingPayload>
  _write: (data: LandingPayload) => Promise<void>
  _dbCalls: () => number
}

function makeService(snapshot: unknown): Stubbed {
  const svc = Object.create(ShareService.prototype) as Stubbed
  let dbCalls = 0
  let computeCalls = 0
  const written: LandingPayload[] = []

  Object.assign(svc, {
    landingCache: createLandingCache(),
    shareRepo: {
      stats: async () => {
        dbCalls += 1
        return full.stats
      }
    }
  })
  svc._dbCalls = () => dbCalls
  // 模拟真实 readLandingSnapshot：先取 cron_config 原值，再由解析层校验 schema
  svc._read = async () => parseLandingSnapshot(snapshot)
  svc._compute = async () => {
    computeCalls += 1
    return full
  }
  svc._write = async (data) => { written.push(data) }
  Object.assign(svc, {
    readLandingSnapshot: svc._read,
    computeLandingSummary: svc._compute,
    writeLandingSnapshot: svc._write
  })
  ;(svc as unknown as { _computeCalls: () => number })._computeCalls = () => computeCalls
  ;(svc as unknown as { _written: () => LandingPayload[] })._written = () => written
  return svc
}

const calls = (svc: Stubbed) => (svc as unknown as { _computeCalls: () => number })._computeCalls()
const written = (svc: Stubbed) => (svc as unknown as { _written: () => LandingPayload[] })._written()

test('① 快照命中：stats 直接返回快照统计，不再现场跑三发 COUNT', async () => {
  const svc = makeService(full)
  const result = await svc.stats()

  assert.deepEqual(result, full.stats)
  assert.equal(svc._dbCalls(), 0, '不得再调用 shareRepo.stats()')
  assert.equal(calls(svc), 0)
  assert.equal(written(svc).length, 0)
})

test('② 旧快照缺 platformCount：解析层判缺失并 SWR 重算写回，stats 字段完整', async () => {
  const legacy = { stats: { totalShares: 90, movieCount: 40 }, platforms: full.platforms }
  const svc = makeService(legacy)

  const result = await svc.stats()

  assert.deepEqual(result, full.stats, '返回新 schema 的完整统计')
  assert.equal(calls(svc), 1, '旧 schema 触发一次重算')
  assert.equal(written(svc).length, 1)
  assert.equal(written(svc)[0].stats.platformCount, 8)
  // 读桩始终返回旧快照，但缓存已持有新值：后续请求不应重复重算
  const again = await svc.stats()
  assert.deepEqual(again, full.stats)
  assert.equal(calls(svc), 1)
})

test('③ 快照缺失：并发 stats 共享同一次重算', async () => {
  const svc = makeService(null)
  const [a, b] = await Promise.all([svc.stats(), svc.stats()])

  assert.deepEqual(a, full.stats)
  assert.deepEqual(b, full.stats)
  assert.equal(calls(svc), 1, '并发请求只触发一次现场计算')
})
