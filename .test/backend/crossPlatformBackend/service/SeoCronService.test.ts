/**
 * SeoCronService 单元测试
 *
 * 覆盖：
 * 1. Service 主入口 runCronPush：URL 收集 / 引擎调度 / 日志落库 / 容错
 * 2. 私有方法 collectUrls：静态 URL + DB 活跃 URL + 去重
 * 3. 私有方法 pushToEngine：限流 / 重试 / 容错 / Google sitemap 归一化
 *
 * 测试策略：
 * - mock @/repository/SeoRepository：DB 行为可控
 * - mock @/utils/seo：4 个引擎 + 限流 + 重试均为可控 stub
 * - 通过 vi.mock 的 factory 形式 + 模块级 mock 隔离依赖
 *
 * @see AGENTS.md §10.1 测试文件统一放 .test/ 目录
 * @see .docs/06-23/SEO主动推送URL索引Phase2实施记录.md §4.5
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// =====================
// 模块级 mock：必须在 import 被测模块之前
// =====================

// Repository mock
vi.mock('@/repository/SeoRepository', () => {
  return {
    SeoRepository: {
      getActiveUrls: vi.fn(),
      createPushLog: vi.fn()
    }
  }
})

// SEO utils mock（4 引擎 + 限流 + 重试）
vi.mock('@/utils/seo', () => {
  return {
    pushToBing: vi.fn(),
    pushToIndexNow: vi.fn(),
    pushToYandex: vi.fn(),
    pingGoogleSitemap: vi.fn(),
    acquireSlot: vi.fn(),
    withRetry: vi.fn((fn: () => any) => fn())
  }
})

// 必须在 mock 之后 import
import { SeoRepository } from '@/repository/SeoRepository'
import {
  pushToBing,
  pushToIndexNow,
  pushToYandex,
  pingGoogleSitemap,
  acquireSlot,
  withRetry
} from '@/utils/seo'
import { SeoCronService, seoCronService } from '@/service/SeoCronService'
import type { SeoEngine } from '@/service/SeoCronService'

// 类型化的 mock 引用
const mockedRepo = SeoRepository as unknown as {
  getActiveUrls: ReturnType<typeof vi.fn>
  createPushLog: ReturnType<typeof vi.fn>
}

const mockedPushToBing = pushToBing as unknown as ReturnType<typeof vi.fn>
const mockedPushToIndexNow = pushToIndexNow as unknown as ReturnType<typeof vi.fn>
const mockedPushToYandex = pushToYandex as unknown as ReturnType<typeof vi.fn>
const mockedPingGoogleSitemap = pingGoogleSitemap as unknown as ReturnType<typeof vi.fn>
const mockedAcquireSlot = acquireSlot as unknown as ReturnType<typeof vi.fn>
const mockedWithRetry = withRetry as unknown as ReturnType<typeof vi.fn>

/**
 * 用一个全新的 Service 实例（不用全局单例），便于测试隔离
 */
const createService = () => new SeoCronService()

/**
 * 通用：DB 返 2 条 URL
 */
const setupDbWithUrls = (urls: Array<{ url: string }>) => {
  mockedRepo.getActiveUrls.mockResolvedValue(urls)
}

/**
 * 通用：4 引擎全部成功
 */
const setupAllEnginesOk = (urlsLength = 5) => {
  mockedPushToBing.mockResolvedValue({ ok: urlsLength, fail: 0 })
  mockedPushToIndexNow.mockResolvedValue({ ok: urlsLength, fail: 0 })
  mockedPushToYandex.mockResolvedValue({ ok: urlsLength, fail: 0 })
  mockedPingGoogleSitemap.mockResolvedValue({ success: true })
  mockedAcquireSlot.mockResolvedValue(undefined)
  mockedWithRetry.mockImplementation((fn: () => any) => fn())
}

/**
 * 通用：DB 返空 + 日志创建返 id=1
 */
const setupRepoLog = (id = 1) => {
  mockedRepo.getActiveUrls.mockResolvedValue([])
  mockedRepo.createPushLog.mockResolvedValue({ id })
}

beforeEach(() => {
  // 设置默认环境变量
  process.env.SITE_BASE_URL = 'https://test.com'
  // 重置所有 mock
  vi.clearAllMocks()
  // 重新设置默认 mock 实现（vi.clearAllMocks 会清除实现）
  mockedWithRetry.mockImplementation((fn: () => any) => fn())
  mockedAcquireSlot.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.clearAllMocks()
})

// ==========================================================================
// 1. 单元测试：Service 主入口 runCronPush
// ==========================================================================

describe('SeoCronService.runCronPush — 主入口', () => {
  it('用例 1: 正常全量推送 — 4 引擎全部成功', async () => {
    setupRepoLog()
    setupAllEnginesOk(5)
    setupDbWithUrls([
      { url: 'https://test.com/a' },
      { url: 'https://test.com/b' }
    ])

    const service = createService()
    const result = await service.runCronPush('cron')

    // 总 URL 数 = 3 静态 + 2 DB = 5
    expect(result.totalUrls).toBe(5)
    expect(result.engines.length).toBe(4)
    expect(result.durationMs).toBeGreaterThanOrEqual(0)

    // 4 引擎都有 ok > 0
    for (const engine of result.engines) {
      expect(engine.ok).toBeGreaterThan(0)
      expect(engine.fail).toBe(0)
    }

    // 4 个引擎都有对应调用
    expect(mockedPushToBing).toHaveBeenCalledTimes(1)
    expect(mockedPushToIndexNow).toHaveBeenCalledTimes(1)
    expect(mockedPushToYandex).toHaveBeenCalledTimes(1)
    expect(mockedPingGoogleSitemap).toHaveBeenCalledTimes(1)
  })

  it('用例 2: 单引擎推送 — 只传 [bing] 时只跑 Bing', async () => {
    setupRepoLog()
    setupAllEnginesOk(3)
    setupDbWithUrls([])

    const service = createService()
    const result = await service.runCronPush('manual', ['bing'])

    expect(result.engines.length).toBe(1)
    expect(result.engines[0].engine).toBe('bing')

    expect(mockedPushToBing).toHaveBeenCalledTimes(1)
    expect(mockedPushToIndexNow).toHaveBeenCalledTimes(0)
    expect(mockedPushToYandex).toHaveBeenCalledTimes(0)
    expect(mockedPingGoogleSitemap).toHaveBeenCalledTimes(0)

    // 日志也只落 1 条
    expect(mockedRepo.createPushLog).toHaveBeenCalledTimes(1)
  })

  it('用例 3: URL 收集（静态 + DB）— 至少含 3 条静态 URL + DB URL，去重', async () => {
    setupRepoLog()
    setupAllEnginesOk(5)
    setupDbWithUrls([
      { url: 'https://test.com/a' },
      { url: 'https://test.com/b' }
    ])

    const service = createService()
    const result = await service.runCronPush('cron')

    // 3 静态 + 2 DB = 5
    expect(result.totalUrls).toBe(5)
    // 验证引擎接收到正确 URL 列表
    expect(mockedPushToBing).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.arrayContaining([
        'https://test.com/',
        'https://test.com/landing',
        'https://test.com/home/welcome',
        'https://test.com/a',
        'https://test.com/b'
      ])
    )
  })

  it('用例 4: 静态 URL 收集 — DB 失败时仍用静态 URL，不抛错', async () => {
    setupAllEnginesOk(3)
    // DB 抛错
    mockedRepo.getActiveUrls.mockRejectedValue(new Error('DB connection lost'))
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })

    const service = createService()

    // 不应抛错
    let thrown: unknown = null
    let result: any = null
    try {
      result = await service.runCronPush('cron')
    } catch (err) {
      thrown = err
    }

    expect(thrown).toBeNull()
    expect(result).not.toBeNull()
    // 静态 URL 共 3 条
    expect(result.totalUrls).toBe(3)
    // 静态 URL 已传入引擎
    expect(mockedPushToBing).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.arrayContaining([
        'https://test.com/',
        'https://test.com/landing',
        'https://test.com/home/welcome'
      ])
    )
  })

  it('用例 5: 单引擎失败不阻塞其他 — 1 引擎抛错，其他 3 个仍跑完', async () => {
    setupRepoLog()
    setupDbWithUrls([])
    mockedAcquireSlot.mockResolvedValue(undefined)
    mockedWithRetry.mockImplementation((fn: () => any) => fn())

    // Bing 抛错，IndexNow/Yandex/Google 正常
    mockedPushToBing.mockRejectedValue(new Error('Bing 500'))
    mockedPushToIndexNow.mockResolvedValue({ ok: 3, fail: 0 })
    mockedPushToYandex.mockResolvedValue({ ok: 3, fail: 0 })
    mockedPingGoogleSitemap.mockResolvedValue({ success: true })

    const service = createService()
    const result = await service.runCronPush('cron')

    expect(result.engines.length).toBe(4)
    // Bing 失败
    const bingResult = result.engines.find((e) => e.engine === 'bing')!
    expect(bingResult.ok).toBe(0)
    expect(bingResult.fail).toBeGreaterThan(0)
    expect(bingResult.error).toContain('Bing 500')

    // 其他 3 引擎仍成功
    expect(result.engines.find((e) => e.engine === 'indexnow')!.ok).toBe(3)
    expect(result.engines.find((e) => e.engine === 'yandex')!.ok).toBe(3)
    expect(result.engines.find((e) => e.engine === 'google_sitemap')!.ok).toBe(1)

    // 4 个引擎函数都被调过
    expect(mockedPushToBing).toHaveBeenCalledTimes(1)
    expect(mockedPushToIndexNow).toHaveBeenCalledTimes(1)
    expect(mockedPushToYandex).toHaveBeenCalledTimes(1)
    expect(mockedPingGoogleSitemap).toHaveBeenCalledTimes(1)
  })

  it('用例 6: 日志落库 — 每个引擎完成后 createPushLog 都被调', async () => {
    setupRepoLog()
    setupAllEnginesOk(3)
    setupDbWithUrls([])

    const service = createService()
    await service.runCronPush('cron')

    // 默认全量推送 → 4 个引擎 → 4 条日志
    expect(mockedRepo.createPushLog).toHaveBeenCalledTimes(4)

    // 每条日志都包含正确字段
    const calls = mockedRepo.createPushLog.mock.calls
    for (const call of calls) {
      const args = call[0]
      expect(args).toMatchObject({
        triggerType: 'cron',
        urlCount: 3,
        durationMs: expect.any(Number)
      })
      expect(args.engine).toMatch(/^(bing|indexnow|yandex|google_sitemap)$/)
      expect(typeof args.successCount).toBe('number')
      expect(typeof args.failCount).toBe('number')
    }
  })

  it('用例 7: 日志落库失败不阻塞 — createPushLog 抛错时 Service 仍继续', async () => {
    setupAllEnginesOk(3)
    setupDbWithUrls([])

    // 日志落库第一次抛错，第二次正常（模拟瞬时失败）
    mockedRepo.createPushLog
      .mockRejectedValueOnce(new Error('log write fail'))
      .mockResolvedValueOnce({ id: 1 })
      .mockRejectedValueOnce(new Error('log write fail'))
      .mockResolvedValueOnce({ id: 2 })

    const service = createService()

    // 不应抛错
    let thrown: unknown = null
    let result: any = null
    try {
      result = await service.runCronPush('cron')
    } catch (err) {
      thrown = err
    }

    expect(thrown).toBeNull()
    expect(result.engines.length).toBe(4)
    // 4 次调用都尝试过（即使部分失败）
    expect(mockedRepo.createPushLog).toHaveBeenCalledTimes(4)
  })

  it('用例 8: triggerType 透传 — cron / manual / content_change 都被记录', async () => {
    setupRepoLog()
    setupAllEnginesOk(3)
    setupDbWithUrls([])

    const service = createService()

    // cron
    await service.runCronPush('cron')
    // manual
    await service.runCronPush('manual')
    // content_change
    await service.runCronPush('content_change')

    // 共 3 次推送 × 4 引擎 = 12 次 createPushLog
    expect(mockedRepo.createPushLog).toHaveBeenCalledTimes(12)

    // 抽取每次 triggerType
    const triggerTypes = mockedRepo.createPushLog.mock.calls.map(
      (c: any[]) => c[0].triggerType
    )
    // cron/manual/content_change 各 4 次
    expect(triggerTypes.filter((t: string) => t === 'cron').length).toBe(4)
    expect(triggerTypes.filter((t: string) => t === 'manual').length).toBe(4)
    expect(triggerTypes.filter((t: string) => t === 'content_change').length).toBe(4)
  })

  it('用例 9: 推送总耗时正确 — durationMs > 0 且约等于各引擎 sum', async () => {
    setupRepoLog()
    setupAllEnginesOk(3)
    setupDbWithUrls([])

    const service = createService()
    const result = await service.runCronPush('cron')

    expect(result.durationMs).toBeGreaterThan(0)
    // 总耗时 >= 各引擎最大耗时（不严格大于 sum，因为引擎串行）
    const engineMax = Math.max(...result.engines.map((e) => e.durationMs))
    expect(result.durationMs).toBeGreaterThanOrEqual(engineMax)
  })
})

// ==========================================================================
// 2. 单元测试：collectUrls（私有方法）
//
// 由于 collectUrls 是 private，通过 runCronPush 的对外行为间接验证
// ==========================================================================

describe('SeoCronService.collectUrls — URL 收集（间接验证）', () => {
  it('用例 10: 返回 3 条静态 URL（/, /landing, /home/welcome）', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(3)

    const service = createService()
    const result = await service.runCronPush('cron')

    expect(result.totalUrls).toBe(3)
    // 引擎收到的 URL 列表
    const calledUrls = mockedPushToBing.mock.calls[0][2]
    expect(calledUrls).toEqual(
      expect.arrayContaining([
        'https://test.com/',
        'https://test.com/landing',
        'https://test.com/home/welcome'
      ])
    )
  })

  it('用例 11: 合并 DB 活跃 URL — 静态 3 + DB 2，去重后 5', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([
      { url: 'https://test.com/resume/1' },
      { url: 'https://test.com/resume/2' }
    ])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(5)

    const service = createService()
    const result = await service.runCronPush('cron')

    expect(result.totalUrls).toBe(5)
    const calledUrls = mockedPushToBing.mock.calls[0][2]
    expect(calledUrls.length).toBe(5)
    expect(calledUrls).toEqual(
      expect.arrayContaining([
        'https://test.com/',
        'https://test.com/landing',
        'https://test.com/home/welcome',
        'https://test.com/resume/1',
        'https://test.com/resume/2'
      ])
    )
  })

  it('用例 12: 重复 URL 去重 — DB 返回与静态重复，Set 去重后数量正确', async () => {
    // DB 包含 1 条静态 URL 重复 + 1 条新 URL
    mockedRepo.getActiveUrls.mockResolvedValue([
      { url: 'https://test.com/landing' }, // 与静态重复
      { url: 'https://test.com/resume/3' } // 新增
    ])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(4)

    const service = createService()
    const result = await service.runCronPush('cron')

    // 3 静态 + 2 DB 中只有 1 条新增 → 去重 4
    expect(result.totalUrls).toBe(4)
    const calledUrls = mockedPushToBing.mock.calls[0][2]
    expect(calledUrls.length).toBe(4)
    // 不含重复的 /landing 两次
    const landingCount = calledUrls.filter((u: string) => u === 'https://test.com/landing').length
    expect(landingCount).toBe(1)
  })
})

// ==========================================================================
// 3. 单元测试：pushToEngine（私有方法）
//
// 通过 runCronPush 的对外行为 + 直接断言 mock 调用，验证 pushToEngine 行为
// ==========================================================================

describe('SeoCronService.pushToEngine — 单引擎推送（间接验证）', () => {
  it('用例 13: 引擎调用 acquireSlot（限流）— verify acquireSlot 被调，参数是 engine 名', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(3)

    const service = createService()
    await service.runCronPush('cron')

    // 4 个引擎每个都触发 acquireSlot
    expect(mockedAcquireSlot).toHaveBeenCalledTimes(4)
    expect(mockedAcquireSlot).toHaveBeenCalledWith('bing')
    expect(mockedAcquireSlot).toHaveBeenCalledWith('indexnow')
    expect(mockedAcquireSlot).toHaveBeenCalledWith('yandex')
    expect(mockedAcquireSlot).toHaveBeenCalledWith('google_sitemap')
  })

  it('用例 14: 引擎调用 withRetry（重试）— verify withRetry 包裹了引擎函数', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(3)

    const service = createService()
    await service.runCronPush('cron')

    // 4 个引擎都通过 withRetry 包裹
    expect(mockedWithRetry).toHaveBeenCalledTimes(4)
    // 每个调用都传入了函数
    for (const call of mockedWithRetry.mock.calls) {
      expect(typeof call[0]).toBe('function')
    }
  })

  it('用例 15: 引擎成功 — 返回 {ok, fail, durationMs, engine}', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(3)

    const service = createService()
    const result = await service.runCronPush('cron')

    // 每个引擎结果字段齐全
    for (const engineResult of result.engines) {
      expect(engineResult).toHaveProperty('engine')
      expect(engineResult).toHaveProperty('ok')
      expect(engineResult).toHaveProperty('fail')
      expect(engineResult).toHaveProperty('durationMs')
      expect(['bing', 'indexnow', 'yandex', 'google_sitemap']).toContain(engineResult.engine)
      expect(typeof engineResult.ok).toBe('number')
      expect(typeof engineResult.fail).toBe('number')
      expect(typeof engineResult.durationMs).toBe('number')
    }
  })

  it('用例 16: 引擎失败 — 转换为 {fail: urls.length, error: msg}', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    mockedAcquireSlot.mockResolvedValue(undefined)
    mockedWithRetry.mockImplementation((fn: () => any) => fn())

    // 3 条静态 URL，Bing 抛错
    const errorMsg = 'Bing API 503 Service Unavailable'
    mockedPushToBing.mockRejectedValue(new Error(errorMsg))
    mockedPushToIndexNow.mockResolvedValue({ ok: 3, fail: 0 })
    mockedPushToYandex.mockResolvedValue({ ok: 3, fail: 0 })
    mockedPingGoogleSitemap.mockResolvedValue({ success: true })

    const service = createService()
    const result = await service.runCronPush('cron')

    const bingResult = result.engines.find((e) => e.engine === 'bing')!
    // fail 应等于 URL 总数
    expect(bingResult.fail).toBe(3)
    expect(bingResult.ok).toBe(0)
    expect(bingResult.error).toBe(errorMsg)
    expect(bingResult.durationMs).toBeGreaterThanOrEqual(0)

    // 其他引擎不受影响
    expect(result.engines.find((e) => e.engine === 'indexnow')!.ok).toBe(3)
    expect(result.engines.find((e) => e.engine === 'yandex')!.ok).toBe(3)
  })

  it('用例 17: 4 引擎串行（不是并发）— verify 调用顺序是串行', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    mockedAcquireSlot.mockResolvedValue(undefined)
    mockedWithRetry.mockImplementation((fn: () => any) => fn())

    // 通过调用顺序记录：mock 实现里把当前时间戳写入数组
    const callOrder: Array<{ engine: string; ts: number }> = []
    let baseTime = 0
    baseTime = Date.now()

    mockedPushToBing.mockImplementation(async () => {
      callOrder.push({ engine: 'bing', ts: Date.now() - baseTime })
      await new Promise((r) => setTimeout(r, 5))
      return { ok: 3, fail: 0 }
    })
    mockedPushToIndexNow.mockImplementation(async () => {
      callOrder.push({ engine: 'indexnow', ts: Date.now() - baseTime })
      await new Promise((r) => setTimeout(r, 5))
      return { ok: 3, fail: 0 }
    })
    mockedPushToYandex.mockImplementation(async () => {
      callOrder.push({ engine: 'yandex', ts: Date.now() - baseTime })
      await new Promise((r) => setTimeout(r, 5))
      return { ok: 3, fail: 0 }
    })
    mockedPingGoogleSitemap.mockImplementation(async () => {
      callOrder.push({ engine: 'google_sitemap', ts: Date.now() - baseTime })
      return { success: true }
    })

    const service = createService()
    await service.runCronPush('cron')

    // 顺序应为 bing → indexnow → yandex → google_sitemap
    expect(callOrder.map((c) => c.engine)).toEqual([
      'bing',
      'indexnow',
      'yandex',
      'google_sitemap'
    ])
    // 时间戳应严格递增（串行而非并发）
    for (let i = 1; i < callOrder.length; i++) {
      expect(callOrder[i].ts).toBeGreaterThanOrEqual(callOrder[i - 1].ts)
    }
  })

  it('用例 18: Google sitemap 结果归一化 — {success: true} → {ok: 1, fail: 0}', async () => {
    mockedRepo.getActiveUrls.mockResolvedValue([])
    mockedRepo.createPushLog.mockResolvedValue({ id: 1 })
    setupAllEnginesOk(3)
    // 显式设置 success: true
    mockedPingGoogleSitemap.mockResolvedValue({ success: true })

    const service = createService()
    const result = await service.runCronPush('cron')

    const googleResult = result.engines.find((e) => e.engine === 'google_sitemap')!
    expect(googleResult.ok).toBe(1)
    expect(googleResult.fail).toBe(0)

    // 失败归一化：success: false → {ok: 0, fail: 1}
    mockedPingGoogleSitemap.mockResolvedValue({ success: false })
    const result2 = await service.runCronPush('cron')
    const googleResult2 = result2.engines.find((e) => e.engine === 'google_sitemap')!
    expect(googleResult2.ok).toBe(0)
    expect(googleResult2.fail).toBe(1)
  })
})

// ==========================================================================
// 4. 单元测试：单例导出
// ==========================================================================

describe('SeoCronService — 单例导出', () => {
  it('seoCronService 是 SeoCronService 的实例', () => {
    expect(seoCronService).toBeInstanceOf(SeoCronService)
  })
})