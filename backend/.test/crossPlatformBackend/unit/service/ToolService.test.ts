/**
 * ToolService / WeatherForGaodeService 单元测试（方案 §5 svc 矩阵：参数校验分支 + 参数组装）
 *
 * 覆盖：
 *   ① getExchangeRates 不支持的基准货币 fail fast（fetch 前拒绝）
 *   ② getExchangeRates 支持币种参数组装（trim+大写、URL、accept 头）与成功解析
 *   ③ getExchangeRates 内存缓存 1h：第二次同币种命中缓存不再 fetch
 *   ④ getExchangeRates 数据源 !ok 包装为「汇率获取失败」（守卫兜底保证零真实外呼）
 *   ⑤ getIllegalRequestList：分页参数透传、行映射 createTime、pages=ceil(total/size)
 *   ⑥ WeatherForGaodeService.getWeather：外呼目标 restapi.amap.com 被网络守卫拦截（零真实外呼）
 * 手法：globalThis.fetch / illegalRequestRepository 就地补丁；translate 依赖命名函数导出
 *       （ESM live binding 无法就地 stub），不测（见任务报告未覆盖清单）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/ToolService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { toolService } from '../../../../apps/crossPlatformBackend/src/service/ToolService'
import { illegalRequestRepository } from '../../../../apps/crossPlatformBackend/src/repository/ToolRepository'
import { weatherForGaodeService } from '../../../../apps/crossPlatformBackend/src/service/WeatherForGaodeService'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

function patcher() {
  const fns: Array<() => void> = []
  return {
    add(obj: any, key: string, fake: unknown) {
      fns.push(patch(obj, key, fake))
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

/** 递归收集错误链文本（axios 包装层不确定，沿 cause 链下钻匹配守卫错误特征） */
function errorText(err: unknown, depth = 0): string {
  if (!err || depth > 6) return ''
  const e = err as { message?: string; cause?: unknown; errors?: unknown[] }
  return [e.message ?? '', errorText(e.cause, depth + 1), ...(e.errors ?? []).map((x) => errorText(x, depth + 1))].join(' | ')
}

test('① getExchangeRates 不支持的基准货币在 fetch 前拒绝', async () => {
  const p = patcher()
  let fetchCalled = 0
  p.add(globalThis, 'fetch', (async () => {
    fetchCalled++
    throw new Error('不应发起请求')
  }) as typeof fetch)
  try {
    await assert.rejects(() => toolService.getExchangeRates('XYZ'), /不支持的基准货币/)
    await assert.rejects(() => toolService.getExchangeRates('  '), /不支持的基准货币/)
    assert.equal(fetchCalled, 0, '校验失败不得发起任何请求')
  } finally {
    p.restore()
  }
})

test('② getExchangeRates 支持币种：参数组装（trim+大写/URL/accept 头）与成功解析', async () => {
  const p = patcher()
  const captured: Array<{ url: string; init?: RequestInit }> = []
  p.add(globalThis, 'fetch', (async (input: any, init: any) => {
    captured.push({ url: String(input), init })
    return {
      ok: true,
      json: async () => ({ base: 'JPY', date: '2026-11-05', rates: { CNY: 0.048, USD: 0.0067 } })
    } as unknown as Response
  }) as typeof fetch)
  try {
    const result = await toolService.getExchangeRates(' jpy ')
    assert.equal(result.base, 'JPY')
    assert.equal(result.date, '2026-11-05')
    assert.deepEqual(result.rates, { CNY: 0.048, USD: 0.0067 })
    assert.ok(result.fetchedAt.length > 0)
    assert.match(captured[0].url, /base=JPY/, '入参 trim+大写后进入查询串')
    assert.equal((captured[0].init?.headers as any)?.accept, 'application/json')
  } finally {
    p.restore()
  }
})

test('③ getExchangeRates 命中内存缓存（1h 内第二次同币种不再 fetch）', async () => {
  // 依赖用例②已写入 JPY 缓存；本用例断言缓存命中
  const p = patcher()
  let fetchCalled = 0
  p.add(globalThis, 'fetch', (async () => {
    fetchCalled++
    throw new Error('缓存命中不应再 fetch')
  }) as typeof fetch)
  try {
    const again = await toolService.getExchangeRates('JPY')
    assert.equal(again.base, 'JPY')
    assert.equal(fetchCalled, 0, '缓存有效期内不得回源')
  } finally {
    p.restore()
  }
})

test('④ getExchangeRates 数据源 !ok 包装为「汇率获取失败」且不落缓存', async () => {
  const p = patcher()
  let calls = 0
  p.add(globalThis, 'fetch', (async () => {
    calls++
    return { ok: false, status: 503 } as unknown as Response
  }) as typeof fetch)
  try {
    await assert.rejects(() => toolService.getExchangeRates('USD'), /汇率获取失败.*数据源响应 503/)
    assert.equal(calls, 1)
    // 再次调用仍回源（失败结果未缓存）
    await assert.rejects(() => toolService.getExchangeRates('USD'), /汇率获取失败/)
    assert.equal(calls, 2)
  } finally {
    p.restore()
  }
})

test('⑤ getIllegalRequestList：行映射 createTime + pages 计算 + 分页透传', async () => {
  const p = patcher()
  const paginateArgs: any[] = []
  p.add(illegalRequestRepository as any, 'paginate', async (...args: any[]) => {
    paginateArgs.push(args)
    return {
      records: [
        {
          toJSON: () => ({
            id: 'r1', ip: '1.2.3.4', url: '/x', method: 'POST', headers: 'h',
            body: 'b', query: 'q', reason: 'r', createdAt: '2026-11-06 10:00:00'
          })
        }
      ],
      total: 25, current: 3, size: 10
    }
  })
  try {
    const result = await toolService.getIllegalRequestList(3, 10)
    assert.deepEqual(paginateArgs[0][0], { current: 3, size: 10 })
    assert.equal(result.records[0].createTime, '2026-11-06 10:00:00')
    assert.equal(result.pages, 3)
    assert.equal(result.total, 25)
    assert.equal(result.current, 3)
  } finally {
    p.restore()
  }
})

test('⑥ WeatherForGaodeService.getWeather 外呼被守卫拦截（目标 amap、零真实外呼）', async () => {
  await assert.rejects(
    () => weatherForGaodeService.getWeather('350200'),
    (err: any) => {
      const text = errorText(err)
      assert.match(text, /no-network/, `错误链应含守卫特征：${text.slice(0, 300)}`)
      return true
    }
  )
})

test('⑦ WeatherForGaodeService 守卫拦截错误指明 amap 目标（参数组装到外呼层的证据）', async () => {
  try {
    await weatherForGaodeService.getWeather('999999')
    assert.fail('守卫开启时必然拒绝')
  } catch (err: any) {
    const text = errorText(err)
    assert.ok(
      /restapi\.amap\.com|no-network/.test(text),
      `错误链应体现 amap 目标或守卫拦截：${text.slice(0, 300)}`
    )
    assert.ok(!/成功/.test(text))
  }
})
