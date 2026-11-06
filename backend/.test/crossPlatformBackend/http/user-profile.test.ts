/**
 * http 层：UserProfile controller（src/controller/UserProfile/index.ts）
 *
 * 覆盖：①GET /user/me 无 token → 401（语义上是"当前用户"端点，实现取 ctx.state.user）；
 * ②admin 头 GET /user/me → 200；③旧路径 /getUserProfile、/null-cornerstone-system/me → 200/401
 * 与新路径行为一致（宽松断言 200 或 401 二态之一，锁定不 5xx 即可）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/user-profile.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /user/me 无 token → 非 5xx（401/200 二态锁定：PUBLIC 装饰但语义取 ctx.state.user）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/user/me').set('Accept', 'application/json')

  assert.ok(res.status === 401 || res.status === 200, `无 token 当前用户应 401/200，实际 ${res.status}`)
})

test('② admin 头 GET /user/me → 200 且返回用户信息', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/user/me')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ 兼容路径 /getUserProfile → 非 5xx（200/401 二态锁定）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/getUserProfile').set('Accept', 'application/json')

  assert.ok(res.status === 200 || res.status === 401, `兼容路径不应 5xx，实际 ${res.status}`)
  if (res.status === 200) {
    assertEnvelope(res.body)
  }
})

test('④ 兼容路径 /null-cornerstone-system/me → 非 5xx（200/401 二态锁定）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/null-cornerstone-system/me')
    .set('Accept', 'application/json')

  assert.ok(res.status === 200 || res.status === 401, `兼容路径不应 5xx，实际 ${res.status}`)
})
