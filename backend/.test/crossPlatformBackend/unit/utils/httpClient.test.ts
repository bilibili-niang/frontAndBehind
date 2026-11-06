/**
 * httpClient 单测（步骤 4 自测，全程 fetchImpl stub 不触外网）
 *
 * 覆盖：①网络错误重试 2 次后抛；②500 重试后成功；③404 不重试直接抛；
 * ④连续失败触发熔断 open → 后续调用秒抛 BreakerOpenError；⑤fetchImpl 注入生效。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/httpClient.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  httpJson,
  BreakerOpenError,
  HttpJsonStatusError,
  resetBreakers
} from '../../../../apps/crossPlatformBackend/src/utils/httpClient'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：本文件全程注入 fetchImpl stub，真实 fetch 若被误触立即炸出
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/** 构造伪 Response（httpJson 只消费 ok/status/text/json） */
function stubResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => JSON.parse(JSON.stringify(body))
  } as unknown as Response

}

test('①网络错误 → 重试 2 次（共 3 次尝试）后抛出原始错误', async () => {
  let calls = 0
  const failing = async (): Promise<Response> => {
    calls++
    throw new TypeError('fetch failed')
  }
  await assert.rejects(
    httpJson('https://unit.test/api', {
      fetchImpl: failing,
      breakerKey: 't-net',
      retry: { retries: 2, minTimeout: 1, factor: 1 }
    }),
    /fetch failed/
  )
  assert.equal(calls, 3, '应为 1 次初始 + 2 次重试')
})

test('②500 → 触发重试，第 3 次成功返回 JSON', async () => {
  let calls = 0
  const flaky = async (): Promise<Response> => {
    calls++
    return calls < 3 ? stubResponse(500, { msg: 'boom' }) : stubResponse(200, { data: 'ok' })
  }
  const data = await httpJson<{ data: string }>('https://unit.test/api', {
    fetchImpl: flaky,
    breakerKey: 't-5xx',
    retry: { retries: 2, minTimeout: 1, factor: 1 }
  })
  assert.equal(data.data, 'ok')
  assert.equal(calls, 3)
})

test('③404 → 不重试直接抛 HttpJsonStatusError', async () => {
  let calls = 0
  const notFound = async (): Promise<Response> => {
    calls++
    return stubResponse(404, { error: 'not found' })
  }
  await assert.rejects(
    httpJson('https://unit.test/api', {
      fetchImpl: notFound,
      breakerKey: 't-4xx',
      retry: { retries: 2, minTimeout: 1, factor: 1 }
    }),
    (e: unknown) => e instanceof HttpJsonStatusError && e.status === 404
  )
  assert.equal(calls, 1, '4xx 不应重试')
})

test('④连续失败触发熔断 open → 后续调用秒抛 BreakerOpenError', async () => {
  resetBreakers()
  let calls = 0
  const failing = async (): Promise<Response> => {
    calls++
    throw new TypeError('fetch failed')
  }
  const opts = {
    fetchImpl: failing as typeof fetch,
    breakerKey: 't-breaker',
    // retries: 0 → 每次调用 1 次尝试，快速累积失败计数（volumeThreshold=5）
    retry: { retries: 0, minTimeout: 1, factor: 1 }
  }
  // 前 5 次正常失败（网络错误），第 5 次 failed 时错误率 100% > 50% → open
  for (let i = 0; i < 5; i++) {
    await assert.rejects(httpJson('https://unit.test/api', opts), /fetch failed/)
  }
  const callsBeforeOpen = calls
  const start = Date.now()
  await assert.rejects(
    httpJson('https://unit.test/api', opts),
    (e: unknown) => e instanceof BreakerOpenError && e.breakerKey === 't-breaker'
  )
  assert.equal(calls, callsBeforeOpen, 'open 态不应再触达 fetch')
  assert.ok(Date.now() - start < 200, 'open 态应秒抛而非等待超时')
  resetBreakers()
})

test('⑤fetchImpl 注入生效：请求参数透传 + 响应 JSON 解析', async () => {
  let seenUrl = ''
  let seenInit: RequestInit | null = null
  const ok = async (url: string | URL, init?: RequestInit): Promise<Response> => {
    seenUrl = String(url)
    seenInit = init ?? null
    return stubResponse(200, { hello: 'world' })
  }
  const data = await httpJson<{ hello: string }>('https://unit.test/api?x=1', {
    fetchImpl: ok as typeof fetch,
    method: 'POST',
    headers: { 'user-agent': 'unit-test' },
    body: '{"a":1}',
    breakerKey: 't-inject'
  })
  assert.equal(data.hello, 'world')
  assert.equal(seenUrl, 'https://unit.test/api?x=1')
  assert.equal(seenInit?.method, 'POST')
  assert.deepEqual(seenInit?.headers, { 'user-agent': 'unit-test' })
  assert.equal(seenInit?.body, '{"a":1}')
})

test('⑥每次重试获得独立 AbortSignal（2026-11-06 审查修复回归）', async () => {
  resetBreakers()
  const signals: AbortSignal[] = []
  let calls = 0
  const flaky = async (_url: string | URL, init?: RequestInit): Promise<Response> => {
    calls++
    signals.push(init?.signal as AbortSignal)
    // 首次尝试模拟"耗满超时"的传输失败，验证重试拿到的是新信号而非已过期的旧信号
    return calls < 2 ? Promise.reject(new TypeError('fetch failed')) : stubResponse(200, { ok: 1 })
  }
  const data = await httpJson<{ ok: number }>('https://unit.test/api', {
    fetchImpl: flaky as typeof fetch,
    breakerKey: 't-signal',
    retry: { retries: 2, minTimeout: 1, factor: 1 }
  })
  assert.equal(data.ok, 1)
  assert.equal(signals.length, 2, '应有 2 次尝试')
  assert.notEqual(signals[0], signals[1], '两次尝试的 AbortSignal 必须是不同实例（各自独立倒计时）')
  assert.ok(!signals[1].aborted, '第 2 次尝试的信号不应已过期')
  resetBreakers()
})
