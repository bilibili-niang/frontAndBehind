/**
 * http 层：SystemPage controller（src/controller/SystemPage/index.ts）
 *
 * 覆盖：①无 token → 401（create/update/delete/detail/list）；②admin 头 list → 200；
 * ③POST create 缺参 → 400；④GET detail 缺参 → 非 5xx（query 校验分支）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/system-page.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 全部端点无 token → 401', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).post('/api/system-page/create').send({ scene: 't14d_scene', title: 't14d_title' }),
    request(app.callback()).put(`/api/system-page/update/${FAKE_NUMERIC_ID}`).send({}),
    request(app.callback()).delete('/api/system-page/delete').query({ id: String(FAKE_NUMERIC_ID) }),
    request(app.callback()).get('/api/system-page/detail').query({ id: String(FAKE_NUMERIC_ID) }),
    request(app.callback()).get('/api/system-page/list')
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /system-page/list → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/system-page/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ admin 头 POST /system-page/create 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/system-page/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('④ admin 头 GET /system-page/detail 缺参 → 非 5xx（query 校验分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/system-page/detail')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `detail 缺参不应 5xx，实际 ${res.status}`)
})
