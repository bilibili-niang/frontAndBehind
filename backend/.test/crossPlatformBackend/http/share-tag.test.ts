/**
 * http 层：ShareTagController（src/controller/Share/ShareTagController.ts）
 *
 * 覆盖：①公开 GET /share/tag/list → 200；②管理写端点无 token → 401；
 * ③admin 头 POST /share/tag/create 造 t14d_ 标签 → 200 + after 清理（幂等）；
 * ④createType/createTag/updateTag 缺参 → 非 5xx（zod 校验分支）；⑤PUT /admin/share/:id/tags 假 ID → 非 5xx。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-tag.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { cleanupByPrefix, TEST_DATA_PREFIX } from '../helpers/db'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

after(async () => {
  // 清理本文件造的 share 标签（表名 shareTag/shareTagType，name 唯一索引，t14d_ 前缀幂等）
  await cleanupByPrefix('shareTag', 'name', `${TEST_DATA_PREFIX}tag_http`).catch(() => {})
  await cleanupByPrefix('shareTagType', 'name', `${TEST_DATA_PREFIX}tag_type_http`).catch(() => {})
})

test('① 公开 GET /share/tag/list → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/share/tag/list').set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `标签列表应成功：${res.body.msg}`)
})

test('② 管理写端点无 token → 401（create/createType/update/delete/setShareTags）', async () => {
  const app = await buildApp()
  const fake = fakeId('tag')
  const cases = [
    request(app.callback()).post('/api/share/tag/create').send({}),
    request(app.callback()).post('/api/share/tag/type/create').send({}),
    request(app.callback()).put(`/api/share/tag/update/${fake}`).send({}),
    request(app.callback()).delete(`/api/share/tag/delete/${fake}`),
    request(app.callback()).put(`/api/admin/share/${fake}/tags`).send({})
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('③ admin 头 POST /share/tag/create 造 t14d_ 标签 → 200（after 清理）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/tag/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({ name: `${TEST_DATA_PREFIX}tag_http_${Date.now().toString(36)}` })

  assert.equal(res.status, 200, `造 share 标签应成功：${JSON.stringify(res.body).slice(0, 200)}`)
  assertEnvelope(res.body)
})

test('④ admin 头 createType / updateTag 缺参 → 非 5xx（zod 校验分支）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const cases = [
    request(app.callback()).post('/api/share/tag/type/create').send({}),
    request(app.callback()).put(`/api/share/tag/update/${FAKE_NUMERIC_ID}`).send({})
  ]
  for (const req of cases) {
    const res = await req.set(headers).set('Accept', 'application/json')
    assert.ok(res.status < 500, `缺参不应 5xx，实际 ${res.status}`)
  }
})

test('⑤ admin 头 PUT /admin/share/:id/tags 假 ID → 非 5xx', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .put(`/api/admin/share/${fakeId('share')}/tags`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assert.ok(res.status < 500, `假 ID 打标签不应 5xx，实际 ${res.status}`)
})
