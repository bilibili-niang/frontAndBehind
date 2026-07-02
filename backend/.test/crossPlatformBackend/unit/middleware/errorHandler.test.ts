/**
 * errorHandler 中间件单元测试
 * 测试业务错误和系统错误的处理
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { errorHandler, BusinessError, ErrorCode } from '@/middleware/errorHandler'

function createCtx() {
  return {
    status: 200 as number,
    body: null as any,
    ip: '127.0.0.1',
    method: 'GET',
    path: '/test',
    headers: { 'user-agent': 'test' },
    request: { body: null, query: {} },
  }
}

describe('errorHandler 中间件', () => {

  it('正常通过时不拦截', async () => {
    const ctx = createCtx()
    let nextCalled = false
    await errorHandler(ctx as any, async () => { nextCalled = true })
    assert.equal(nextCalled, true)
    assert.equal(ctx.body, null)
  })

  it('BusinessError 返回指定状态码和错误信息', async () => {
    const ctx = createCtx()
    await errorHandler(ctx as any, async () => {
      throw new BusinessError('参数错误', ErrorCode.BAD_REQUEST)
    })
    assert.equal(ctx.status, 400)
    assert.equal(ctx.body.msg, '参数错误')
  })

  it('BusinessError 403 返回禁止状态码', async () => {
    const ctx = createCtx()
    await errorHandler(ctx as any, async () => {
      throw new BusinessError('无权限', ErrorCode.FORBIDDEN)
    })
    assert.equal(ctx.status, 403)
    assert.equal(ctx.body.msg, '无权限')
  })

  it('普通系统错误返回 500', async () => {
    const ctx = createCtx()
    await errorHandler(ctx as any, async () => {
      throw new Error('数据库连接失败')
    })
    assert.equal(ctx.status, 500)
  })

  it('带 status 的 HTTP 错误使用其 status', async () => {
    const ctx = createCtx()
    const err = new Error('Not Found') as any
    err.status = 404
    await errorHandler(ctx as any, async () => { throw err })
    assert.equal(ctx.status, 404)
  })

  it('BusinessError 可携带 data', async () => {
    const ctx = createCtx()
    await errorHandler(ctx as any, async () => {
      throw new BusinessError('校验失败', 400, { field: 'email' })
    })
    assert.equal(ctx.status, 400)
    assert.deepEqual(ctx.body.data, { field: 'email' })
  })
})
