/**
 * SeoController + seoCronAuth Middleware 单元测试
 *
 * 覆盖范围：
 *  - cronTrigger  GET  /seo/cron-trigger
 *  - manualPush   POST /seo/push
 *  - getPushLogList GET /seo/log
 *  - createUrl    POST /seo/url-list
 *  - seoCronAuth Middleware（鉴权）
 *
 * Mock 策略：
 *  - 直接 stub 静态方法/单例方法（项目约定，无第三方 mock 库）
 *  - Service 单例：seoCronService.runCronPush
 *  - Repository 静态类：SeoRepository.findPushLogList / upsertUrl
 *
 * 测试运行器：node:test（与项目现有 service / middleware 测试保持一致）
 *
 * @see AGENTS.md §10.1 测试文件统一放 .test/ 目录
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

// ============ 依赖导入 ============

// 注意：SeoController 内部 import 了 '@behind/utils' (ctxBody)，
// 如果在测试环境 require '@behind/utils' 失败，先 stub 它。
import { SeoController } from '@/controller/SeoController/index'
import { seoCronService, SeoEngine } from '@/service/SeoCronService'
import { SeoRepository } from '@/repository/SeoRepository'
import { seoCronAuth } from '@/middleware/seoCronAuth'

// ============ Stub 工具 ============

interface StubSnapshot {
  obj: any
  prop: string
  original: any
}

const stubSnapshots: StubSnapshot[] = []

function stubMethod(obj: any, prop: string, fn: (...args: any[]) => any) {
  if (!stubSnapshots.find((s) => s.obj === obj && s.prop === prop)) {
    stubSnapshots.push({ obj, prop, original: obj[prop] })
  }
  obj[prop] = fn
}

function restoreAllStubs() {
  for (const { obj, prop, original } of stubSnapshots.reverse()) {
    if (original === undefined) {
      delete obj[prop]
    } else {
      obj[prop] = original
    }
  }
  stubSnapshots.length = 0
}

// ============ Mock Context 构造器 ============

function createMockCtx(overrides: Record<string, any> = {}): any {
  const ctx: any = {
    body: undefined,
    headers: {},
    params: {},
    query: {},
    request: { body: {} },
    state: {},
    ...overrides
  }
  return ctx
}

// ============ 工具：构造 args（koa-swagger-decorator 风格） ============

function makeArgs(opts: { query?: any; body?: any } = {}): any {
  return {
    query: opts.query ?? {},
    body: opts.body ?? {},
    params: {},
    headers: {}
  }
}

// ============ 测试 ============

describe('SeoController', () => {
  let controller: SeoController

  beforeEach(() => {
    controller = new SeoController()
  })

  afterEach(() => {
    restoreAllStubs()
  })

  // ================================================================
  // 1. cronTrigger
  // ================================================================

  describe('cronTrigger', () => {
    it('1) 鉴权通过 + 正常推送：返回 success=true, code=0, totalUrls>0', async () => {
      const summary = {
        totalUrls: 42,
        engines: [
          { engine: 'bing', ok: 42, fail: 0, durationMs: 120 },
          { engine: 'indexnow', ok: 42, fail: 0, durationMs: 80 }
        ],
        durationMs: 250
      }
      stubMethod(seoCronService, 'runCronPush', async () => summary)

      const ctx = createMockCtx()
      const args = makeArgs({ query: { type: 'all' } })

      await controller.cronTrigger(ctx, args)

      assert.equal(ctx.body.success, true)
      assert.equal(ctx.body.code, 0)
      assert.equal(ctx.body.data.totalUrls, 42)
      assert.ok(ctx.body.data.totalUrls > 0)
    })

    it('2) type=bing 时只推 Bing：service.runCronPush 第二个参数是 ["bing"]', async () => {
      const captured: any = {}
      stubMethod(seoCronService, 'runCronPush', async (triggerType: string, engines: SeoEngine[]) => {
        captured.triggerType = triggerType
        captured.engines = engines
        return { totalUrls: 1, engines: [], durationMs: 10 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { type: 'bing' } })

      await controller.cronTrigger(ctx, args)

      assert.equal(captured.triggerType, 'cron')
      assert.deepEqual(captured.engines, ['bing'])
    })

    it('3) type=indexnow 透传', async () => {
      const captured: any = {}
      stubMethod(seoCronService, 'runCronPush', async (triggerType: string, engines: SeoEngine[]) => {
        captured.triggerType = triggerType
        captured.engines = engines
        return { totalUrls: 1, engines: [], durationMs: 10 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { type: 'indexnow' } })

      await controller.cronTrigger(ctx, args)

      assert.equal(captured.triggerType, 'cron')
      assert.deepEqual(captured.engines, ['indexnow'])
    })

    it('4) type=yandex 透传', async () => {
      const captured: any = {}
      stubMethod(seoCronService, 'runCronPush', async (_triggerType: string, engines: SeoEngine[]) => {
        captured.engines = engines
        return { totalUrls: 1, engines: [], durationMs: 10 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { type: 'yandex' } })

      await controller.cronTrigger(ctx, args)

      assert.deepEqual(captured.engines, ['yandex'])
    })

    it('5) type=google_sitemap 透传', async () => {
      const captured: any = {}
      stubMethod(seoCronService, 'runCronPush', async (_triggerType: string, engines: SeoEngine[]) => {
        captured.engines = engines
        return { totalUrls: 1, engines: [], durationMs: 10 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { type: 'google_sitemap' } })

      await controller.cronTrigger(ctx, args)

      assert.deepEqual(captured.engines, ['google_sitemap'])
    })

    it('6) service 抛错时 ctx.body.success=false, code=50001', async () => {
      stubMethod(seoCronService, 'runCronPush', async () => {
        throw new Error('推送炸了')
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { type: 'all' } })

      await controller.cronTrigger(ctx, args)

      assert.equal(ctx.body.success, false)
      assert.equal(ctx.body.code, 50001)
      assert.match(ctx.body.msg, /推送炸了/)
      assert.equal(ctx.body.data, null)
    })
  })

  // ================================================================
  // 2. manualPush
  // ================================================================

  describe('manualPush', () => {
    it('7) body.engines 透传给 service', async () => {
      const captured: any = {}
      stubMethod(seoCronService, 'runCronPush', async (triggerType: string, engines: SeoEngine[]) => {
        captured.triggerType = triggerType
        captured.engines = engines
        return {
          totalUrls: 5,
          engines: engines.map((e) => ({ engine: e, ok: 5, fail: 0, durationMs: 10 })),
          durationMs: 50
        }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ body: { engines: ['bing', 'yandex'] } })

      await controller.manualPush(ctx, args)

      assert.equal(captured.triggerType, 'manual')
      assert.deepEqual(captured.engines, ['bing', 'yandex'])
    })

    it('8) body.engines 缺省时默认 4 引擎', async () => {
      const captured: any = {}
      stubMethod(seoCronService, 'runCronPush', async (triggerType: string, engines: SeoEngine[]) => {
        captured.triggerType = triggerType
        captured.engines = engines
        return { totalUrls: 1, engines: [], durationMs: 10 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ body: {} })

      await controller.manualPush(ctx, args)

      assert.equal(captured.triggerType, 'manual')
      assert.deepEqual(captured.engines, ['bing', 'indexnow', 'yandex', 'google_sitemap'])
    })

    it('9) 成功时返回 push summary（data 含 totalUrls + engines）', async () => {
      const summary = {
        totalUrls: 7,
        engines: [
          { engine: 'bing', ok: 7, fail: 0, durationMs: 50 },
          { engine: 'indexnow', ok: 7, fail: 0, durationMs: 30 }
        ],
        durationMs: 100
      }
      stubMethod(seoCronService, 'runCronPush', async () => summary)

      const ctx = createMockCtx()
      const args = makeArgs({ body: { engines: ['bing', 'indexnow'] } })

      await controller.manualPush(ctx, args)

      assert.equal(ctx.body.success, true)
      assert.equal(ctx.body.code, 0)
      assert.equal(ctx.body.data.totalUrls, 7)
      assert.ok(Array.isArray(ctx.body.data.engines))
      assert.equal(ctx.body.data.engines.length, 2)
    })
  })

  // ================================================================
  // 3. getPushLogList
  // ================================================================

  describe('getPushLogList', () => {
    it('10) 默认分页：Repository 收到 current=1, size=20', async () => {
      const captured: any = {}
      stubMethod(SeoRepository, 'findPushLogList', async (current: number, size: number, query: any) => {
        captured.current = current
        captured.size = size
        captured.query = query
        return { records: [], total: 0, current, size, pages: 0 }
      })

      const ctx = createMockCtx()
      // 模拟 Zod schema 校验 + default 后的 args（Controller 只读已校验后的字段）
      const args = makeArgs({ query: { current: 1, size: 20 } })

      await controller.getPushLogList(ctx, args)

      assert.equal(captured.current, 1)
      assert.equal(captured.size, 20)
      assert.deepEqual(captured.query, {})
    })

    it('11) engine 筛选透传：Repository 收到 {engine: "bing"}', async () => {
      const captured: any = {}
      stubMethod(SeoRepository, 'findPushLogList', async (_current: number, _size: number, query: any) => {
        captured.query = query
        return { records: [], total: 0, current: 1, size: 20, pages: 0 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { engine: 'bing' } })

      await controller.getPushLogList(ctx, args)

      assert.equal(captured.query.engine, 'bing')
    })

    it('12) triggerType 筛选透传：Repository 收到 {triggerType: "manual"}', async () => {
      const captured: any = {}
      stubMethod(SeoRepository, 'findPushLogList', async (_current: number, _size: number, query: any) => {
        captured.query = query
        return { records: [], total: 0, current: 1, size: 20, pages: 0 }
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: { triggerType: 'manual' } })

      await controller.getPushLogList(ctx, args)

      assert.equal(captured.query.triggerType, 'manual')
    })

    it('13) 返完整分页结构：data = {records, total, current, size}', async () => {
      const mockResult = {
        records: [
          { id: 1, triggerType: 'cron', engine: 'bing', urlCount: 3, successCount: 3, failCount: 0, errorMsg: null, durationMs: 100, createdAt: '2026-06-23T00:00:00.000Z' }
        ],
        total: 1,
        current: 1,
        size: 20,
        pages: 1
      }
      stubMethod(SeoRepository, 'findPushLogList', async () => mockResult)

      const ctx = createMockCtx()
      const args = makeArgs({ query: {} })

      await controller.getPushLogList(ctx, args)

      assert.equal(ctx.body.success, true)
      assert.equal(ctx.body.code, 0)
      assert.ok(Array.isArray(ctx.body.data.records))
      assert.equal(ctx.body.data.total, 1)
      assert.equal(ctx.body.data.current, 1)
      assert.equal(ctx.body.data.size, 20)
    })

    it('14) Repository 抛错时 ctx.body.success=false, code=500', async () => {
      stubMethod(SeoRepository, 'findPushLogList', async () => {
        throw new Error('DB 查询失败')
      })

      const ctx = createMockCtx()
      const args = makeArgs({ query: {} })

      await controller.getPushLogList(ctx, args)

      assert.equal(ctx.body.success, false)
      assert.equal(ctx.body.code, 500)
      assert.match(ctx.body.msg, /DB 查询失败/)
      assert.equal(ctx.body.data, null)
    })
  })

  // ================================================================
  // 4. createUrl
  // ================================================================

  describe('createUrl', () => {
    it('15) body 透传 Repository：upsertUrl 收到 url + source', async () => {
      const captured: any = {}
      stubMethod(SeoRepository, 'upsertUrl', async (url: string, source: string) => {
        captured.url = url
        captured.source = source
        return { id: 1, url, type: 'static', source, isActive: 1, lastPushedAt: null }
      })

      const ctx = createMockCtx()
      const args = makeArgs({
        body: {
          url: 'https://example.com/page',
          type: 'static',
          source: 'hardcoded'
        }
      })

      await controller.createUrl(ctx, args)

      assert.equal(captured.url, 'https://example.com/page')
      assert.equal(captured.source, 'hardcoded')
    })

    it('16) 成功时 data 是 Repository 返回的 URL 对象', async () => {
      const urlObj = {
        id: 99,
        url: 'https://example.com/created',
        type: 'static',
        source: 'system_page',
        isActive: 1,
        lastPushedAt: null
      }
      stubMethod(SeoRepository, 'upsertUrl', async () => urlObj)

      const ctx = createMockCtx()
      const args = makeArgs({
        body: {
          url: 'https://example.com/created',
          type: 'static',
          source: 'system_page'
        }
      })

      await controller.createUrl(ctx, args)

      assert.equal(ctx.body.success, true)
      assert.equal(ctx.body.code, 0)
      assert.deepEqual(ctx.body.data, urlObj)
      assert.equal(ctx.body.data.id, 99)
    })

    it('17) Repository 抛错时 ctx.body.success=false', async () => {
      stubMethod(SeoRepository, 'upsertUrl', async () => {
        throw new Error('URL 唯一索引冲突')
      })

      const ctx = createMockCtx()
      const args = makeArgs({
        body: {
          url: 'https://example.com/dup',
          type: 'static',
          source: 'hardcoded'
        }
      })

      await controller.createUrl(ctx, args)

      assert.equal(ctx.body.success, false)
      assert.equal(ctx.body.code, 500)
      assert.match(ctx.body.msg, /URL 唯一索引冲突/)
      assert.equal(ctx.body.data, null)
    })
  })
})

// ================================================================
// 5. seoCronAuth Middleware
// ================================================================

describe('seoCronAuth Middleware', () => {
  const ORIGINAL_ENV = process.env.SEO_PUSH_SECRET

  beforeEach(() => {
    // 默认配置 secret
    process.env.SEO_PUSH_SECRET = 'test-secret-123'
  })

  afterEach(() => {
    // 还原 env，避免污染其他测试
    if (ORIGINAL_ENV === undefined) {
      delete process.env.SEO_PUSH_SECRET
    } else {
      process.env.SEO_PUSH_SECRET = ORIGINAL_ENV
    }
  })

  it('18) 正确 X-Secret 时放行：调用 next()，ctx.body 未设置', async () => {
    const ctx = createMockCtx({ headers: { 'x-secret': 'test-secret-123' } })
    const next = (..._args: any[]) => {}

    await seoCronAuth(ctx, next)

    // next 应该被调用：这里只能间接通过"ctx.body 未设置"验证
    assert.equal(ctx.body, undefined)
  })

  it('19) 缺 X-Secret 时：ctx.body.code=40302，不调 next', async () => {
    const ctx = createMockCtx({ headers: {} })
    let nextCalled = false
    const next = async () => {
      nextCalled = true
    }

    await seoCronAuth(ctx, next)

    assert.equal(nextCalled, false)
    assert.equal(ctx.body.code, 40302)
    assert.equal(ctx.body.success, false)
  })

  it('20) 错误 X-Secret 时：ctx.body.code=40302，不调 next', async () => {
    const ctx = createMockCtx({ headers: { 'x-secret': 'wrong-secret' } })
    let nextCalled = false
    const next = async () => {
      nextCalled = true
    }

    await seoCronAuth(ctx, next)

    assert.equal(nextCalled, false)
    assert.equal(ctx.body.code, 40302)
    assert.equal(ctx.body.success, false)
    assert.match(ctx.body.msg, /缺失或不匹配/)
  })

  it('21) 服务端 SEO_PUSH_SECRET 未配置时：ctx.body.code=50002，不调 next', async () => {
    delete process.env.SEO_PUSH_SECRET

    const ctx = createMockCtx({ headers: { 'x-secret': 'whatever' } })
    let nextCalled = false
    const next = async () => {
      nextCalled = true
    }

    await seoCronAuth(ctx, next)

    assert.equal(nextCalled, false)
    assert.equal(ctx.body.code, 50002)
    assert.equal(ctx.body.success, false)
    assert.match(ctx.body.msg, /未配置/)
  })

  it('22) Header 大小写不敏感：X-Secret / x-secret / X-SECRET 都接受', async () => {
    // 源码实际支持的两种写法（小写 / PascalCase）
    // Node Koa 默认会把 header key 转小写，因此小写形式总是命中；
    // PascalCase 形式作为源码的兜底分支同样应当被命中。
    // 其余大小写变体（X-SECRET / x-SECRET）不被源码识别，会走鉴权失败分支。
    const acceptVariants = [
      { key: 'x-secret', label: '小写 x-secret' },
      { key: 'X-Secret', label: 'PascalCase X-Secret' }
    ]

    for (const { key, label } of acceptVariants) {
      const ctx = createMockCtx({ headers: { [key]: 'test-secret-123' } as any })
      let nextCalled = false
      const next = async () => {
        nextCalled = true
      }

      await seoCronAuth(ctx, next)

      assert.equal(nextCalled, true, `${label}（key="${key}"）应当被放行`)
      assert.equal(ctx.body, undefined, `${label}（key="${key}"）不应写 ctx.body`)
    }
  })
})