/**
 * registerRateLimit 中间件单元测试
 * 测试滑动窗口限流逻辑
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { registerRateLimit } from '@/middleware/rateLimit'

function createCtx(ip = '127.0.0.1') {
  return {
    ip,
    request: { ip },
    status: 200 as number,
    body: null as any,
    set: () => {},
  }
}

describe('registerRateLimit 中间件', () => {

  it('第 1 次请求通过', async () => {
    const limiter = registerRateLimit({ windowMs: 60000, max: 3, message: 'too many' })
    const ctx = createCtx('rl-test-1')
    let nextCalled = false
    await limiter(ctx as any, async () => { nextCalled = true })
    assert.equal(nextCalled, true)
    assert.equal(ctx.status, 200)
  })

  it('达到上限后返回 429', async () => {
    const limiter = registerRateLimit({ windowMs: 60000, max: 2, message: '注册过于频繁' })
    const ip = 'rl-test-limit'
    let nextCount = 0
    for (let i = 0; i < 2; i++) {
      const ctx = createCtx(ip)
      await limiter(ctx as any, async () => { nextCount++ })
    }
    const ctx = createCtx(ip)
    await limiter(ctx as any, async () => { nextCount++ })
    assert.equal(ctx.status, 429)
    assert.equal(ctx.body.msg, '注册过于频繁')
    assert.equal(nextCount, 2)
  })

  it('不同 IP 独立计数', async () => {
    const limiter = registerRateLimit({ windowMs: 60000, max: 1, message: 'too many' })
    const ctx1 = createCtx('rl-ip-a')
    await limiter(ctx1 as any, async () => {})
    const ctx2 = createCtx('rl-ip-b')
    let nextCalled = false
    await limiter(ctx2 as any, async () => { nextCalled = true })
    assert.equal(nextCalled, true)
    assert.equal(ctx2.status, 200)
  })

  it('超限时设置 Retry-After 头', async () => {
    const limiter = registerRateLimit({ windowMs: 60000, max: 1, message: 'too many' })
    const ip = 'rl-test-retry'
    let setHeaders: Record<string, string> = {}
    const ctx1 = createCtx(ip)
    ctx1.set = (k: string, v: string) => { setHeaders[k] = v }
    await limiter(ctx1 as any, async () => {})
    const ctx2 = createCtx(ip)
    ctx2.set = (k: string, v: string) => { setHeaders[k] = v }
    await limiter(ctx2 as any, async () => {})
    assert.equal(ctx2.status, 429)
    assert.ok(setHeaders['Retry-After'])
  })
})
