/**
 * http 层：ShareItemController（src/controller/Share/ShareItemController.ts）
 *
 * 覆盖：①列表组无 token → 401；②admin 头 platforms/items/versions 假 key → 200；
 * ③detail/set-status/merge-into/remove 假 ID → 非 5xx；④POST items/:id/status 缺参 → 非 5xx；
 * ⑤POST /admin/share/items/enrich 缺参 → 非 5xx（enrich 触发型绝不真实执行）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-item.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 列表组无 token → 401', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).get('/api/admin/share/platforms'),
    request(app.callback()).get('/api/admin/share/items'),
    request(app.callback()).get(`/api/admin/share/items/versions/${fakeId('key')}`),
    // idParam 是 32 位十六进制，fakeId 的 t14d_ 前缀会被 zod 拦成 400
    request(app.callback()).post('/api/admin/share/items/enrich').send({ ids: ['a'.repeat(32)] })
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET platforms / items → 200 分页契约', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/admin/share/platforms', '/api/admin/share/items?current=1&size=10']) {
    const res = await request(app.callback()).get(p).set(headers).set('Accept', 'application/json')
    assert.equal(res.status, 200, `GET ${p} 应 200`)
    assertEnvelope(res.body)
  }
})

test('③ admin 头 GET versions/假key、detail/假ID → 非 5xx', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const cases = [
    request(app.callback()).get(`/api/admin/share/items/versions/${fakeId('key')}`),
    request(app.callback()).get(`/api/admin/share/items/${FAKE_NUMERIC_ID}`)
  ]
  for (const req of cases) {
    const res = await req.set(headers).set('Accept', 'application/json')
    assert.ok(res.status < 500, `假 key/ID 不应 5xx，实际 ${res.status}`)
  }
})

test('④ admin 头 POST items/假ID/status、merge-into、DELETE 假ID → 非 5xx', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const cases = [
    request(app.callback()).post(`/api/admin/share/items/${FAKE_NUMERIC_ID}/status`).send({}),
    request(app.callback()).post(`/api/admin/share/items/${FAKE_NUMERIC_ID}/merge-into/${FAKE_NUMERIC_ID + 1}`).send({}),
    request(app.callback()).delete(`/api/admin/share/items/${FAKE_NUMERIC_ID}`),
    request(app.callback()).delete(`/api/admin/share/items/${FAKE_NUMERIC_ID}/edges/${fakeId('share')}`)
  ]
  for (const req of cases) {
    const res = await req.set(headers).set('Accept', 'application/json')
    assert.ok(res.status < 500, `假 ID 操作不应 5xx，实际 ${res.status}`)
  }
})

test('⑤ admin 头 POST /admin/share/items/enrich 缺参 → 非 5xx（触发型绝不真实执行）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/admin/share/items/enrich')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assert.ok(res.status < 500, `enrich 缺参不应 5xx，实际 ${res.status}`)
})
