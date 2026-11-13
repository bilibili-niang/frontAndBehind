/**
 * seo 限流器与重试工具单测（Wave2 mu / 方案 §5 矩阵 utils）
 *
 * 覆盖 src/utils/seo/rateLimiter.ts（令牌桶）与 src/utils/seo/retry.ts（指数退避）：
 * ① acquireSlot 未知引擎 → reject；
 * ② ENGINE_CONFIGS 契约：5 引擎齐全（baidu 2026-11-13 补齐）、capacity ≥ refillRate、google_sitemap 低速率独立配置；
 * ③ acquireSlot('indexnow')（refillRate=10 高速率）快速返回；
 * ④ 令牌桶按引擎隔离：google_sitemap 走独立桶不影响 indexnow（低速率引擎单独 validate 配置，
 *    不实际等待其 10s 补充周期——测试预算考虑）；
 * ④b acquireSlot('baidu') 正常 resolve（历史缺陷：缺桶配置直接 reject 致 baidu 引擎恒 fail）；
 * ⑤ withRetry 首次成功不重试；⑥ 失败后重试成功（微小延迟）；⑦ shouldRetry=false 立即抛不重试；
 * ⑧ 用尽重试抛最后一次错误；⑨ onRetry 回调收到 attempt/delayMs 且 delay 封顶 maxDelayMs。
 *
 * 纯内存：桶状态为模块级 Map（node:test 单文件独立子进程，无跨文件泄漏）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/seoTools.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { acquireSlot, ENGINE_CONFIGS } from '../../../../apps/crossPlatformBackend/src/utils/seo/rateLimiter'
import { withRetry } from '../../../../apps/crossPlatformBackend/src/utils/seo/retry'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：限流/重试均为纯内存工具，守卫兜底
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('① acquireSlot 未知引擎 → 拒绝且错误信息含引擎名', async () => {
  await assert.rejects(
    () => acquireSlot('not-an-engine'),
    /unknown engine: not-an-engine/
  )
})

test('② ENGINE_CONFIGS 契约：5 引擎齐全（含 baidu）、capacity ≥ refillRate、google_sitemap 独立低速率', () => {
  const engines = Object.keys(ENGINE_CONFIGS)
  for (const name of ['bing', 'indexnow', 'yandex', 'google_sitemap', 'baidu']) {
    assert.ok(engines.includes(name), `引擎 ${name} 应在配置表中`)
  }
  for (const [name, cfg] of Object.entries(ENGINE_CONFIGS)) {
    assert.ok(cfg.capacity >= cfg.refillRate, `${name} capacity 应 ≥ refillRate`)
    assert.ok(cfg.capacity > 0, `${name} capacity 必须为正`)
  }
  assert.equal(ENGINE_CONFIGS.google_sitemap.refillRate, 0.1, 'google_sitemap 10 秒 1 次（0.1 QPS）')
  assert.equal(ENGINE_CONFIGS.bing.refillRate, 1)
  assert.equal(ENGINE_CONFIGS.indexnow.refillRate, 10)
  assert.equal(ENGINE_CONFIGS.baidu.refillRate, 1, 'baidu 保守 1 QPS')
})

test("③ acquireSlot('indexnow')（refillRate=10）快速返回（≤1s，实际等待 ≤100ms 量级）", async () => {
  const start = Date.now()
  await acquireSlot('indexnow')
  const elapsed = Date.now() - start
  assert.ok(elapsed < 1000, `高速率引擎首次获取应在秒级内返回，实际 ${elapsed}ms`)
})

test("④ 令牌桶按引擎隔离：bing（refillRate=1）首次获取走自身等待，indexnow 不受影响", async () => {
  // bing 首次：桶空 → 等待 ~1s（refillRate=1）补 1 个令牌
  const bingStart = Date.now()
  await acquireSlot('bing')
  const bingElapsed = Date.now() - bingStart
  assert.ok(bingElapsed >= 50, `bing 桶空首次应等待补充（≥50ms），实际 ${bingElapsed}ms`)
  assert.ok(bingElapsed < 4000, `bing 等待不应失控（<4s），实际 ${bingElapsed}ms`)

  // indexnow 与 bing 桶互不影响：仍能快速返回
  const idxStart = Date.now()
  await acquireSlot('indexnow')
  assert.ok(Date.now() - idxStart < 1000, 'indexnow 桶独立，不受 bing 等待影响')
})

test("④b acquireSlot('baidu') 正常 resolve（缺桶配置曾致引擎恒 fail）", async () => {
  const start = Date.now()
  await acquireSlot('baidu')
  const elapsed = Date.now() - start
  // 首次桶空 → refillRate=1 等待 ~1s 补令牌
  assert.ok(elapsed >= 50, `baidu 桶空首次应等待补充（≥50ms），实际 ${elapsed}ms`)
  assert.ok(elapsed < 4000, `baidu 等待不应失控（<4s），实际 ${elapsed}ms`)
})

test('⑤ withRetry 首次成功 → 直接返回不重试', async () => {
  let calls = 0
  const retries: unknown[] = []
  const result = await withRetry(
    async () => {
      calls++
      return 'ok'
    },
    { maxRetries: 3, initialDelayMs: 1, onRetry: (...args) => retries.push(args) }
  )
  assert.equal(result, 'ok')
  assert.equal(calls, 1, '成功后不再尝试')
  assert.equal(retries.length, 0, '无重试则不触发 onRetry')
})

test('⑥ withRetry 失败 2 次第 3 次成功 → 返回成功结果且重试 2 次', async () => {
  let calls = 0
  const attempts: number[] = []
  const result = await withRetry(
    async () => {
      calls++
      if (calls < 3) throw new Error(`fail-${calls}`)
      return 'recovered'
    },
    { maxRetries: 3, initialDelayMs: 1, factor: 1, onRetry: (attempt) => attempts.push(attempt) }
  )
  assert.equal(result, 'recovered')
  assert.equal(calls, 3)
  assert.deepEqual(attempts, [1, 2], 'onRetry 收到重试序号（1 起）')
})

test('⑦ shouldRetry=false → 首次失败立即抛，不重试', async () => {
  let calls = 0
  const err = new Error('non-retryable')
  await assert.rejects(
    withRetry(
      async () => {
        calls++
        throw err
      },
      { maxRetries: 5, initialDelayMs: 1, shouldRetry: () => false }
    ),
    (e: unknown) => e === err
  )
  assert.equal(calls, 1, '不可重试错误只尝试一次')
})

test('⑧ 用尽重试 → 抛最后一次错误（非 Error 包装为 Error）', async () => {
  let calls = 0
  const lastErr = new Error('last-failure')
  await assert.rejects(
    withRetry(
      async () => {
        calls++
        throw calls >= 3 ? lastErr : new Error(`early-${calls}`)
      },
      { maxRetries: 2, initialDelayMs: 1, factor: 1 }
    ),
    (e: unknown) => e === lastErr,
    '抛出的是最后一次的错误对象'
  )
  assert.equal(calls, 3, '首次 + 2 次重试')

  // 非 Error 抛出物包装为 Error
  await assert.rejects(
    withRetry(
      async () => {
        throw 'plain-string-failure'
      },
      { maxRetries: 1, initialDelayMs: 1 }
    ),
    (e: unknown) => e instanceof Error && e.message === 'plain-string-failure'
  )
})

test('⑨ 指数退避封顶：onRetry 收到的 delayMs 不超过 maxDelayMs（参数缩小控制真实等待 ~0.4s）', async () => {
  const seenDelays: number[] = []
  await assert.rejects(
    withRetry(
      async () => {
        throw new Error('always-fail')
      },
      {
        maxRetries: 3,
        initialDelayMs: 100,
        maxDelayMs: 120,
        factor: 10, // 100 → 1000 → 10000，第 2/3 次全部封顶 120
        onRetry: (_attempt: number, _err: unknown, delayMs: number) => {
          seenDelays.push(delayMs)
        }
      }
    ),
    /always-fail/
  )
  assert.equal(seenDelays.length, 3)
  assert.ok(seenDelays[0] >= 100, '首次 delay 含 ±30% 抖动，下界 ≥ base')
  for (const delay of seenDelays) {
    assert.ok(delay <= Math.ceil(120 * 1.31), `delay 封顶 maxDelayMs*1.3 抖动上界，实际 ${delay}`)
  }
})
