/**
 * jwtMust 中间件单元测试
 * 测试 Token 校验、用户存在性检查等场景
 * 注意：此测试需要 MySQL 连接（jwtMust 内部调用 User.findOne）
 * 作为集成测试运行，非纯单元测试
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { jwtMust } from '@/middleware/jwtMiddleware'

function createCtx(headers: Record<string, string> = {}) {
  const hdrs = { ...headers }
  return {
    status: 200 as number,
    body: null as any,
    get: (key: string) => hdrs[key] || '',
    set: (_key: string, _val: string) => {},
  }
}

describe('jwtMust 中间件', () => {

  it('无 Token 时返回 401', async () => {
    const ctx = createCtx()
    let nextCalled = false
    await jwtMust(ctx as any, async () => { nextCalled = true })
    assert.equal(ctx.status, 401)
    assert.equal(nextCalled, false)
    assert.match(ctx.body.msg, /未登录/)
  })

  it('Token 无效/过期时返回 401', async () => {
    const ctx = createCtx({ 'Authorization': 'Bearer invalid-token-xxx' })
    await jwtMust(ctx as any, async () => {})
    assert.equal(ctx.status, 401)
    assert.match(ctx.body.msg, /凭证无效/)
  })

  it('Token 中无 id 字段时返回 401（走 catch 分支）', async () => {
    // 使用一个能被 jwt.verify 解码但无 id 的 token
    // 用真实密钥签发一个无 id 的 token
    const jwt = await import('jsonwebtoken')
    const token = jwt.default.sign({ noId: 1 }, process.env.JWT_SECRET || 'secret', { expiresIn: '1h' })
    const ctx = createCtx({ 'Authorization': `Bearer ${token}` })
    await jwtMust(ctx as any, async () => {})
    assert.equal(ctx.status, 401)
    assert.match(ctx.body.msg, /缺少用户ID/)
  })
})
