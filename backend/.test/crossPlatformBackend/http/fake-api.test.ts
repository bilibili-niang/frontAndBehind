/**
 * http 层：FakeApi controller（src/controller/FakeApi/index.ts）
 *
 * 覆盖：①GET /fakeApi/navigationList → 200 分页契约（读导航表，PUBLIC）；
 * ②POST /fakeApi/generate 缺参 → 400（FakeGenerateReq zod 拒绝形态）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/fake-api.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /fakeApi/navigationList → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/fakeApi/navigationList?current=1&size=10')
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `fake 导航列表应成功：${res.body.msg}`)
})

test('② 公开 POST /fakeApi/generate 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/fakeApi/generate')
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})
