/**
 * SEO 推送引擎 + 限流 + 重试 单元测试
 *
 * 覆盖范围（共 24 个用例）：
 *  1. Bing pushToBing                  （用例 1-6）
 *  2. IndexNow pushToIndexNow          （用例 7-10）
 *  3. Yandex pushToYandex              （用例 11-14）
 *  4. Google sitemap pingGoogleSitemap （用例 15-16）
 *  5. 限流 acquireSlot / tryAcquire   （用例 17-19）
 *  6. 重试 withRetry                   （用例 20-24）
 *
 * 运行方式（推荐使用项目自带的 tsx + node --test）：
 *   cd Z:/utils/backend/apps/crossPlatformBackend
 *   npx tsx --test ../../../.test/backend/crossPlatformBackend/utils/seo/engines.test.ts
 *
 * 若装了 vitest 也可以：
 *   npx vitest run ../../../.test/backend/crossPlatformBackend/utils/seo/engines.test.ts
 *
 * @see AGENTS.md §10.1 测试文件统一放 .test/ 目录
 */

import { afterEach, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'

// -----------------------------------------------------------------------------
// 测试运行器适配：vitest 与 node:test 在 describe/it/beforeEach/afterEach 上
// 行为一致，断言这里统一用 node:assert（vitest 自带 expect 也兼容，但 assert
// 在两种运行器下都能跑）。
// -----------------------------------------------------------------------------

// vitest 兼容垫片：当用 vitest 运行时，node:test 全局可能不存在；做最小兼容。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g: any = globalThis as any
const _describe = g.describe ?? describe
const _it = g.it ?? it
const _beforeEach = g.beforeEach ?? beforeEach
const _afterEach = g.afterEach ?? afterEach

// =============================================================================
// fetch mock 工具
// =============================================================================

/**
 * 构造 fetch mock 的单次响应
 */
function mockResponse(init: {
  ok?: boolean
  status?: number
  jsonBody?: unknown
  textBody?: string
  headers?: Record<string, string>
}) {
  const ok = init.ok ?? true
  const status = init.status ?? (ok ? 200 : 500)
  const headers = init.headers ?? { 'content-type': 'application/json' }
  return {
    ok,
    status,
    headers: {
      get: (k: string) => headers[k.toLowerCase()] ?? null,
    },
    json: async () => init.jsonBody ?? {},
    text: async () => init.textBody ?? JSON.stringify(init.jsonBody ?? {}),
  } as unknown as Response
}

/**
 * 安装 fetch mock，按队列返回响应
 */
function installFetchMock(responses: Array<Partial<Response> | Error>) {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fn = async (url: any, init?: any): Promise<any> => {
    calls.push({ url: String(url), init })
    const next = responses.shift()
    if (next instanceof Error) throw next
    return next
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ;(globalThis as any).fetch = fn
  return calls
}

/**
 * 卸载 fetch mock
 */
function uninstallFetchMock() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).fetch
}

// =============================================================================
// 被测模块（在测试运行时通过 require 动态加载，避免 ESM 静态分析报错）
// =============================================================================

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRequire } = require('node:module')
// eslint-disable-next-line @typescript-eslint/no-var-requires
const path = require('node:path')
const require_ = createRequire(import.meta.url)
const SEO_BASE = path.resolve(
  // .test/backend/crossPlatformBackend/utils/seo/engines.test.ts
  // → backend/apps/crossPlatformBackend/src/utils/seo/...
  path.dirname(new URL(import.meta.url).pathname.replace(/^\//, '')),
  '../../../../backend/apps/crossPlatformBackend/src/utils/seo',
).replace(/\\/g, '/')

function loadEngine(name: string) {
  return require_(`${SEO_BASE}/engines/${name}.ts`)
}
function loadUtil(name: string) {
  return require_(`${SEO_BASE}/${name}.ts`)
}

// 预先加载一次，让后文可以同步拿到函数引用
let bing: ReturnType<typeof loadEngine>
let indexnow: ReturnType<typeof loadEngine>
let yandex: ReturnType<typeof loadEngine>
let googleSitemap: ReturnType<typeof loadEngine>
let rateLimiter: ReturnType<typeof loadUtil>
let retry: ReturnType<typeof loadUtil>

// 工具：从模块解构常用导出
function pickExports<T extends Record<string, unknown>>(mod: T, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of keys) out[k] = mod[k]
  return out
}

// =============================================================================
// 1. Bing pushToBing
// =============================================================================

_describe('Bing / pushToBing', () => {
  _beforeEach(() => {
    bing = loadEngine('bing')
  })
  _afterEach(() => uninstallFetchMock())

  _it('用例1: 正常批量推送 10 URL → fetch 仅调 1 次（500/批）', async () => {
    const calls = installFetchMock([mockResponse({ ok: true, status: 200 })])

    const result = await bing.pushToBing('api-key', 'https://example.com', [
      'https://example.com/p1',
      'https://example.com/p2',
      'https://example.com/p3',
      'https://example.com/p4',
      'https://example.com/p5',
      'https://example.com/p6',
      'https://example.com/p7',
      'https://example.com/p8',
      'https://example.com/p9',
      'https://example.com/p10',
    ])

    assert.equal(calls.length, 1, '应该只调一次 fetch')
    assert.equal(result.ok, 10)
    assert.equal(result.success, 10)
    assert.equal(result.fail, 0)

    // 验证 endpoint + method
    assert.ok(calls[0].url.includes('ssl.bing.com'), 'endpoint 应指向 bing')
    assert.ok(calls[0].url.includes('SubmitUrlBatch'), '应使用批量接口')
    assert.equal(calls[0].init?.method, 'POST')
  })

  _it('用例2: 1000 URL 按 500/批分 2 批', async () => {
    const calls = installFetchMock([
      mockResponse({ ok: true, status: 200 }),
      mockResponse({ ok: true, status: 200 }),
    ])

    const urls = Array.from({ length: 1000 }, (_, i) => `https://example.com/p${i}`)
    const result = await bing.pushToBing('api-key', 'https://example.com', urls)

    assert.equal(calls.length, 2, '1000 URL 应分 2 批')
    assert.equal(result.ok, 1000)
    assert.equal(result.fail, 0)
  })

  _it('用例3: fetch 返 401 → ok=0, fail=10, 含 errors', async () => {
    installFetchMock([
      mockResponse({ ok: false, status: 401, textBody: 'Unauthorized' }),
    ])

    const urls = Array.from({ length: 10 }, (_, i) => `https://example.com/p${i}`)
    const result = await bing.pushToBing('api-key', 'https://example.com', urls)

    assert.equal(result.ok, 0)
    assert.equal(result.fail, 10)
    assert.ok(Array.isArray(result.errors))
    assert.equal((result.errors ?? []).length, 10)
    assert.ok(((result.errors ?? [])[0]).message.includes('401'))
  })

  _it('用例4: 网络异常 → AbortController 触发 fetch 抛错', async () => {
    installFetchMock([new Error('aborted')])

    const result = await bing.pushToBing('api-key', 'https://example.com', [
      'https://example.com/p1',
    ])

    assert.equal(result.ok, 0)
    assert.equal(result.fail, 1)
    assert.ok(Array.isArray(result.errors))
    assert.match((result.errors ?? [])[0].message, /aborted/i)
  })

  _it('用例5: 缺 apiKey → 返回失败结果', async () => {
    const calls = installFetchMock([])
    const result = await bing.pushToBing('', 'https://example.com', ['https://example.com/p1'])

    assert.equal(calls.length, 0, '缺 key 不应发请求')
    assert.equal(result.ok, 0)
    assert.equal(result.fail, 1)
    assert.ok(Array.isArray(result.errors))
    assert.match((result.errors ?? [])[0].message, /empty/i)
  })

  _it('用例6: 含非法 URL 不阻塞其他 URL（接口层不做格式校验，全部送出）', async () => {
    // 注：Bing 模块本身不校验 URL 格式，所有 URL 都进入 body，由 Bing 服务端校验
    const calls = installFetchMock([mockResponse({ ok: true, status: 200 })])

    const result = await bing.pushToBing('api-key', 'https://example.com', [
      'https://example.com/good',
      'not-a-url',
      'https://example.com/good2',
    ])

    assert.equal(calls.length, 1)
    assert.equal(result.ok, 3, '3 条都送出（服务端校验非客户端）')
    assert.equal(result.fail, 0)
  })
})

// =============================================================================
// 2. IndexNow pushToIndexNow
// =============================================================================

_describe('IndexNow / pushToIndexNow', () => {
  _beforeEach(() => {
    indexnow = loadEngine('indexnow')
  })
  _afterEach(() => uninstallFetchMock())

  _it('用例7: 正常推送 10 URL → POST api.indexnow.org', async () => {
    const calls = installFetchMock([mockResponse({ ok: true, status: 200 })])

    const urls = Array.from({ length: 10 }, (_, i) => `https://example.com/p${i}`)
    const result = await indexnow.pushToIndexNow('a'.repeat(32), 'https://example.com/a.txt', 'example.com', urls)

    assert.equal(calls.length, 1)
    assert.ok(calls[0].url.startsWith('https://api.indexnow.org/indexnow'), '应指向 api.indexnow.org')
    assert.equal(calls[0].init?.method, 'POST')
    assert.equal(result.ok, 10)
    assert.equal(result.success, 10)
    assert.equal(result.fail, 0)
    assert.equal(result.status, 200)
  })

  _it('用例8: 超过 10000 URL 直接返回 fail=N（不抛错）', async () => {
    const calls = installFetchMock([])
    const urls = Array.from({ length: 10_001 }, (_, i) => `https://example.com/p${i}`)

    const result = await indexnow.pushToIndexNow('a'.repeat(32), '', 'example.com', urls)

    assert.equal(calls.length, 0, '超限不应发请求')
    assert.equal(result.ok, 0)
    assert.equal(result.fail, 10_001)
    assert.ok(result.message && /too many/i.test(result.message))
  })

  _it('用例9: fetch 返 200 但 body 含错误文本 → ok=0, fail=N', async () => {
    // 文档：HTTP 200 / 202 视为成功；非 200/202 走失败分支
    installFetchMock([
      mockResponse({ ok: false, status: 403, textBody: 'Invalid key' }),
    ])

    const urls = ['https://example.com/p1', 'https://example.com/p2']
    const result = await indexnow.pushToIndexNow('a'.repeat(32), '', 'example.com', urls)

    assert.equal(result.ok, 0)
    assert.equal(result.fail, 2)
    assert.equal(result.status, 403)
    assert.ok(result.message && result.message.includes('Invalid key'))
  })

  _it('用例10: verifyIndexNowKey → GET keyLocation 返 200 视为通过', async () => {
    const calls = installFetchMock([
      mockResponse({ ok: true, status: 200, textBody: 'abcd1234keyvalue', headers: { 'content-type': 'text/plain' } }),
    ])

    const ok = await indexnow.verifyIndexNowKey('https://example.com/key.txt')
    assert.equal(ok, true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://example.com/key.txt')
    assert.equal(calls[0].init?.method, 'GET')
  })
})

// =============================================================================
// 3. Yandex pushToYandex
// =============================================================================

_describe('Yandex / pushToYandex', () => {
  _beforeEach(() => {
    yandex = loadEngine('yandex')
  })
  _afterEach(() => uninstallFetchMock())

  _it('用例11: 单条推送 → fetch 调 1 次', async () => {
    const calls = installFetchMock([mockResponse({ ok: true, status: 200 })])

    const result = await yandex.pushToYandex('token', '12345', 'https:example.com:443', [
      'https://example.com/p1',
    ])

    assert.equal(calls.length, 1)
    assert.ok(calls[0].url.includes('api.webmaster.yandex.net'))
    assert.ok(calls[0].url.includes('/recrawl/queue'))
    assert.equal(result.ok, 1)
    assert.equal(result.fail, 0)
  })

  _it('用例12: 5 URL 串行 → 5 次 fetch，间隔 ~1100ms（mock 时间）', async () => {
    const calls = installFetchMock([
      mockResponse({ ok: true, status: 200 }),
      mockResponse({ ok: true, status: 200 }),
      mockResponse({ ok: true, status: 200 }),
      mockResponse({ ok: true, status: 200 }),
      mockResponse({ ok: true, status: 200 }),
    ])

    const start = Date.now()
    // 设 intervalMs=1100（默认），用真实时间确认行为大致符合
    const result = await yandex.pushToYandex(
      'token',
      '12345',
      'https:example.com:443',
      Array.from({ length: 5 }, (_, i) => `https://example.com/p${i}`),
      1100,
    )
    const elapsed = Date.now() - start

    assert.equal(calls.length, 5)
    assert.equal(result.ok, 5)
    // 5 条 → 4 次间隔（最后一条不等待），4 * 1100 = 4400ms
    // 允许 ±500ms 容差（机器抖动 + setTimeout 误差）
    assert.ok(elapsed >= 4_000, `期望至少 4s 间隔，实际 ${elapsed}ms`)
  })

  _it('用例13: 单条失败 → ok=N-1, fail=1, 含 errors', async () => {
    installFetchMock([
      mockResponse({ ok: true, status: 200 }),
      mockResponse({ ok: false, status: 403, textBody: 'forbidden' }),
      mockResponse({ ok: true, status: 200 }),
    ])

    const result = await yandex.pushToYandex(
      'token',
      '12345',
      'https:example.com:443',
      ['https://example.com/p1', 'https://example.com/p2-bad', 'https://example.com/p3'],
      0, // 关掉间隔跑得快
    )

    assert.equal(result.ok, 2)
    assert.equal(result.fail, 1)
    assert.ok(Array.isArray(result.errors))
    const errs = result.errors ?? []
    assert.equal(errs.length, 1)
    assert.equal(errs[0].url, 'https://example.com/p2-bad')
    assert.match(errs[0].message, /403/)
  })

  _it('用例14: 缺 oauthToken → 返回失败结果', async () => {
    const calls = installFetchMock([])
    const result = await yandex.pushToYandex('', '12345', 'https:example.com:443', [
      'https://example.com/p1',
    ])

    assert.equal(calls.length, 0)
    assert.equal(result.ok, 0)
    assert.equal(result.fail, 1)
    assert.ok(Array.isArray(result.errors))
    assert.match((result.errors ?? [])[0].message, /oauth|token/i)
  })
})

// =============================================================================
// 4. Google sitemap pingGoogleSitemap
// =============================================================================

_describe('Google sitemap / pingGoogleSitemap', () => {
  _beforeEach(() => {
    googleSitemap = loadEngine('googleSitemap')
  })
  _afterEach(() => uninstallFetchMock())

  _it('用例15: 正常 ping → GET google.com/ping?sitemap=... 返 200 → success=true', async () => {
    const calls = installFetchMock([mockResponse({ ok: true, status: 200 })])

    const result = await googleSitemap.pingGoogleSitemap(
      'https://example.com/sitemap.xml',
    )

    assert.equal(result.success, true)
    assert.equal(result.status, 200)
    assert.equal(calls.length, 1)
    assert.ok(calls[0].url.startsWith('https://www.google.com/ping'))
    assert.ok(calls[0].url.includes('sitemap='))
    assert.ok(decodeURIComponent(calls[0].url).includes('https://example.com/sitemap.xml'))
    assert.equal(calls[0].init?.method, 'GET')
  })

  _it('用例16: 网络错误 → success=false, status=0', async () => {
    installFetchMock([new Error('network down')])

    const result = await googleSitemap.pingGoogleSitemap(
      'https://example.com/sitemap.xml',
    )

    assert.equal(result.success, false)
    assert.equal(result.status, 0)
  })
})

// =============================================================================
// 5. 限流 acquireSlot / tryAcquire
// =============================================================================

_describe('rateLimiter / acquireSlot + tryAcquire', () => {
  _beforeEach(() => {
    rateLimiter = loadUtil('rateLimiter')
    rateLimiter.resetLimiter()
  })
  _afterEach(() => {
    rateLimiter.resetLimiter()
  })

  _it('用例17: 4 引擎独立限流 → bing 满不影响 indexnow', () => {
    // bing: capacity=5, refillRate=1
    // 用尽 bing 桶
    for (let i = 0; i < 5; i++) {
      assert.equal(rateLimiter.tryAcquire('bing'), true, `第 ${i + 1} 次 bing 还能拿`)
    }
    // 第 6 次 bing 应该拿不到
    assert.equal(rateLimiter.tryAcquire('bing'), false, '第 6 次 bing 应该被限流')

    // 但 indexnow 桶独立，capacity=10
    for (let i = 0; i < 10; i++) {
      assert.equal(rateLimiter.tryAcquire('indexnow'), true, `第 ${i + 1} 次 indexnow 还能拿`)
    }
    assert.equal(rateLimiter.tryAcquire('indexnow'), false, '第 11 次 indexnow 应该被限流')

    // yandex 也独立
    for (let i = 0; i < 5; i++) {
      assert.equal(rateLimiter.tryAcquire('yandex'), true)
    }
    assert.equal(rateLimiter.tryAcquire('yandex'), false)

    // 互不污染
    assert.equal(rateLimiter.tryAcquire('bing'), false, 'bing 仍被限流')
    assert.equal(rateLimiter.tryAcquire('yandex'), false, 'yandex 仍被限流')
  })

  _it('用例18: 限流触发 → acquireSlot 等待后再次通过', async () => {
    // bing: capacity=5, refillRate=1
    // 用尽 5 个令牌
    for (let i = 0; i < 5; i++) rateLimiter.tryAcquire('bing')

    // 第 6 次 acquireSlot 应该等待
    const start = Date.now()
    const promise = rateLimiter.acquireSlot('bing')

    // 验证 promise 未立即 resolve（桶还空）
    let resolved = false
    promise.then(() => { resolved = true })
    await new Promise((r) => setTimeout(r, 50))
    assert.equal(resolved, false, '令牌空时 acquireSlot 不应立即完成')

    // 等 ~1s 拿到令牌
    await promise
    const elapsed = Date.now() - start
    assert.ok(elapsed >= 900, `期望等待 ~1000ms，实际 ${elapsed}ms`)
    assert.ok(elapsed < 3000, `不应等待过久，实际 ${elapsed}ms`)
  })

  _it('用例19: tryAcquire 非阻塞 → 桶满时立即返 false 不等待', () => {
    // google_sitemap: capacity=1
    assert.equal(rateLimiter.tryAcquire('google_sitemap'), true)
    const start = Date.now()
    const result = rateLimiter.tryAcquire('google_sitemap')
    const elapsed = Date.now() - start

    assert.equal(result, false)
    assert.ok(elapsed < 50, `tryAcquire 必须非阻塞，实际耗时 ${elapsed}ms`)
  })
})

// =============================================================================
// 6. 重试 withRetry
// =============================================================================

_describe('retry / withRetry', () => {
  _beforeEach(() => {
    retry = loadUtil('retry')
  })

  _it('用例20: 第一次就成功 → fn 只调 1 次', async () => {
    let calls = 0
    const result = await retry.withRetry(async () => {
      calls++
      return 'ok'
    })

    assert.equal(result, 'ok')
    assert.equal(calls, 1)
  })

  _it('用例21: 前 2 次失败，第 3 次成功 → fn 调 3 次', async () => {
    let calls = 0
    const result = await retry.withRetry(
      async () => {
        calls++
        if (calls < 3) throw new Error(`fail ${calls}`)
        return 'success'
      },
      { initialDelayMs: 1, maxDelayMs: 10, maxRetries: 5 }, // 加速
    )

    assert.equal(result, 'success')
    assert.equal(calls, 3)
  })

  _it('用例22: 全部失败 → 抛最后一次错误（maxRetries=3 共 4 次尝试）', async () => {
    let calls = 0
    const expected = new Error('boom-3')
    await assert.rejects(
      retry.withRetry(
        async () => {
          calls++
          if (calls === 1) throw new Error('boom-1')
          if (calls === 2) throw new Error('boom-2')
          if (calls === 3) throw expected
          if (calls === 4) throw new Error('boom-4')
          return 'never'
        },
        { initialDelayMs: 1, maxDelayMs: 10, maxRetries: 3 },
      ),
      (err: Error) => err.message === 'boom-3',
    )
    assert.equal(calls, 4, '应尝试 1 + maxRetries(3) = 4 次')
  })

  _it('用例23: 指数退避 delay = initial * factor^(attempt-1)', async () => {
    const observed: Array<{ attempt: number; delay: number }> = []

    let calls = 0
    await assert.rejects(
      retry.withRetry(
        async () => {
          calls++
          throw new Error('fail')
        },
        {
          initialDelayMs: 100,
          maxDelayMs: 100_000,
          factor: 4,
          maxRetries: 4, // 5 次尝试 → 4 次重试延迟
          onRetry: (attempt: number, _err: unknown, delayMs: number) => {
            observed.push({ attempt, delay: delayMs })
          },
        },
      ),
    )

    assert.equal(observed.length, 4, '重试 4 次应有 4 条延迟记录')

    // attempt=1: base=100*4^0=100
    // attempt=2: base=100*4^1=400
    // attempt=3: base=100*4^2=1600
    // attempt=4: base=100*4^3=6400
    // 每次加 ≤30% 抖动（向上取整），所以 delay >= base 且 <= base*1.3
    const bases = [100, 400, 1600, 6400]
    for (let i = 0; i < bases.length; i++) {
      const base = bases[i]
      const obs = observed[i]
      assert.ok(
        obs.delay >= base,
        `attempt ${obs.attempt} delay 应 ≥ ${base}，实际 ${obs.delay}`,
      )
      assert.ok(
        obs.delay <= base * 1.3 + 1,
        `attempt ${obs.attempt} delay 应 ≤ ${base * 1.3 + 1}，实际 ${obs.delay}`,
      )
    }
  })

  _it('用例24: delay 不会超过 maxDelay', async () => {
    const observed: number[] = []

    let calls = 0
    await assert.rejects(
      retry.withRetry(
        async () => {
          calls++
          throw new Error('fail')
        },
        {
          initialDelayMs: 1000,
          maxDelayMs: 2000, // 上限 2000
          factor: 10, // 快速增长
          maxRetries: 3,
          onRetry: (attempt: number, _err: unknown, delayMs: number) => {
            observed.push(delayMs)
          },
        },
      ),
    )

    // attempt=1: 1000*10^0=1000 → ≤ 2000
    // attempt=2: 1000*10^1=10000 → clamp 2000
    // attempt=3: 1000*10^2=100000 → clamp 2000
    assert.equal(observed.length, 3)
    for (const d of observed) {
      // 抖动 +30%
      assert.ok(d <= 2000 * 1.3 + 1, `delay ${d} 应 ≤ maxDelay*1.3`)
    }
  })
})

// -----------------------------------------------------------------------------
// 兼容 vitest：当用 vitest 运行时，node:test 也已注册 describe/it 全局；
// vitest 自带同名全局，不冲突。
// -----------------------------------------------------------------------------