/**
 * http 层：ShareAdminController（src/controller/Share/ShareAdminController.ts）
 *
 * 覆盖：①全部端点无 token → 401（list/detail/remove/restore/hard-delete/batch-*）；
 * ②admin 头 list → 200 分页契约；③detail 假 ID → 非 5xx；④batch-delete/batch-restore 缺参 → 400
 * （zod 拒绝，绝不批量改动真实数据）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-admin.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 全部端点无 token → 401', async () => {
  const app = await buildApp()
  const fake = fakeId('share')
  const cases = [
    request(app.callback()).get('/api/admin/share/list'),
    request(app.callback()).get(`/api/admin/share/detail/${fake}`),
    request(app.callback()).delete(`/api/admin/share/remove/${fake}`),
    request(app.callback()).post(`/api/admin/share/restore/${fake}`).send({}),
    request(app.callback()).post('/api/admin/share/batch-status').send({ ids: [fake], status: 1 }),
    request(app.callback()).post('/api/admin/share/batch-delete').send({ ids: [fake] }),
    request(app.callback()).post('/api/admin/share/batch-restore').send({ ids: [fake] }),
    request(app.callback()).post('/api/admin/share/batch-hard-delete').send({ ids: [fake] }),
    request(app.callback()).delete(`/api/admin/share/hard-delete/${fake}`)
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /admin/share/list → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/admin/share/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `share 管理列表应成功：${res.body.msg}`)
})

test('③ admin 头 GET /admin/share/detail/:id 假 ID → 非 5xx', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/admin/share/detail/${fakeId('share')}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 ID 详情不应 5xx，实际 ${res.status}`)
})

test('④ admin 头 POST /admin/share/batch-delete 缺参 → 400（zod 拒绝，不批量改动）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/admin/share/batch-delete')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑤ admin 头 POST /admin/share/batch-restore 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/admin/share/batch-restore')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})
