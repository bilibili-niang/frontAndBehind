/**
 * CORS 中间件单元测试
 * 测试跨域头设置和 OPTIONS 预检请求处理
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

// ============ 被测中间件（内联在 app/index.ts，这里提取出来测试逻辑） ============

async function corsMiddleware(ctx: any, next: () => Promise<void>) {
  ctx.set('Access-Control-Allow-Origin', '*')
  const reqHeaders = ctx.get('Access-Control-Request-Headers')
  const allowHeaders = reqHeaders || 'Content-Type, Authorization, Blade-Auth'
  ctx.set('Access-Control-Allow-Headers', allowHeaders)
  ctx.set('Access-Control-Expose-Headers', 'Content-Type, Authorization, Blade-Auth')
  ctx.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  if (ctx.method === 'OPTIONS') {
    ctx.status = 204
    return
  }
  await next()
}

// ============ 辅助函数 ============

function createCtx(method = 'GET', requestHeaders: Record<string, string> = {}) {
  const headers: Record<string, string> = {}
  const setHeaders: Record<string, string> = {}
  return {
    method,
    status: 200 as number,
    set: (key: string, val: string) => { setHeaders[key] = val },
    get: (key: string) => requestHeaders[key] || '',
    _setHeaders: setHeaders,
  }
}

// ============ Tests ============

describe('CORS 中间件', () => {

  it('设置 Access-Control-Allow-Origin: *', async () => {
    const ctx = createCtx()
    await corsMiddleware(ctx, async () => {})

    assert.equal(ctx._setHeaders['Access-Control-Allow-Origin'], '*')
  })

  it('OPTIONS 请求直接返回 204，不调用 next', async () => {
    const ctx = createCtx('OPTIONS')
    let nextCalled = false
    await corsMiddleware(ctx, async () => { nextCalled = true })

    assert.equal(ctx.status, 204)
    assert.equal(nextCalled, false)
  })

  it('普通请求调用 next()', async () => {
    const ctx = createCtx('POST')
    let nextCalled = false
    await corsMiddleware(ctx, async () => { nextCalled = true })

    assert.equal(nextCalled, true)
  })

  it('使用请求中的 Access-Control-Request-Headers', async () => {
    const ctx = createCtx('GET', {
      'Access-Control-Request-Headers': 'X-Custom-Token'
    })
    await corsMiddleware(ctx, async () => {})

    assert.equal(ctx._setHeaders['Access-Control-Allow-Headers'], 'X-Custom-Token')
  })

  it('无自定义 headers 时使用默认值', async () => {
    const ctx = createCtx('GET')
    await corsMiddleware(ctx, async () => {})

    assert.equal(
      ctx._setHeaders['Access-Control-Allow-Headers'],
      'Content-Type, Authorization, Blade-Auth'
    )
  })

  it('设置 Allow-Methods 包含所有 HTTP 方法', async () => {
    const ctx = createCtx()
    await corsMiddleware(ctx, async () => {})

    assert.equal(
      ctx._setHeaders['Access-Control-Allow-Methods'],
      'GET, POST, PUT, DELETE, OPTIONS'
    )
  })
})
