/**
 * http 层：ShareMetaAdminController（src/controller/Share/ShareMetaAdminController.ts）
 *
 * 覆盖（触发型端点只测鉴权/校验分支，绝不真实外呼 TMDB/AI）：
 * ①全部端点无 token → 401；②admin 头 GET tmdb-config → 200（读配置无外呼）；
 * ③meta-search-all 缺 kw → 非 5xx；④ai-review/meta-enrich/tmdb-enrich 假 ID/缺参 → 非 5xx；
 * ⑤meta-manual-bind/meta-set-primary 缺参 → 非 5xx。meta-search 成功分支（外呼 TMDB）跳过。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-meta-admin.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 全部端点无 token → 401（meta 组外呼风险端点只到鉴权层）', async () => {
  const app = await buildApp()
  const fake = fakeId('share')
  const cases = [
    request(app.callback()).post(`/api/admin/share/ai-review/${fake}`).send({}),
    request(app.callback()).post('/api/admin/share/tmdb-enrich/batch-ids').send({ ids: [fake] }),
    request(app.callback()).post(`/api/admin/share/meta-enrich/${fake}`).send({}),
    request(app.callback()).post('/api/admin/share/tmdb-enrich').send({}),
    request(app.callback()).get('/api/admin/share/meta-search'),
    request(app.callback()).get('/api/admin/share/meta-search-all'),
    request(app.callback()).post('/api/admin/share/meta-manual-bind').send({
      shareId: fake,
      items: [{ externalId: 1, mediaType: 'movie' }]
    }),
    request(app.callback()).post('/api/admin/share/meta-set-primary').send({ shareId: fake, itemId: fakeId('item') }),
    request(app.callback()).post('/api/admin/share/meta-custom-bind').send({ shareId: fake, title: 't14d_title', mediaType: 'movie' }),
    request(app.callback()).post('/api/admin/share/meta-unbind').send({ shareId: fake }),
    request(app.callback()).get('/api/admin/share/tmdb-config'),
    request(app.callback()).put('/api/admin/share/tmdb-config').send({ accessToken: 't14d_tmdb_token' }),
    request(app.callback()).post('/api/admin/share/tmdb-config/test').send({})
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /admin/share/tmdb-config → 200（读本地配置，无外呼）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/admin/share/tmdb-config')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `tmdb 配置读取应成功：${res.body.msg}`)
})

test('③ admin 头 GET meta-search-all 缺 kw → 非 5xx（校验分支，不外呼 TMDB）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/admin/share/meta-search-all')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `meta-search-all 缺 kw 不应 5xx，实际 ${res.status}`)
})

test('④ admin 头 ai-review/meta-enrich/tmdb-enrich 假 ID/缺参 → 非 5xx（不触真实刮削）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const cases = [
    request(app.callback()).post(`/api/admin/share/ai-review/${fakeId('share')}`).send({}),
    request(app.callback()).post(`/api/admin/share/meta-enrich/${fakeId('share')}`).send({}),
    request(app.callback()).post('/api/admin/share/tmdb-enrich/batch-ids').send({})
  ]
  for (const req of cases) {
    const res = await req.set(headers).set('Accept', 'application/json')
    assert.ok(res.status < 500, `假 ID/缺参刮削不应 5xx，实际 ${res.status}`)
  }
})

test('⑤ admin 头 meta-manual-bind / meta-set-primary 缺参 → 非 5xx', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/admin/share/meta-manual-bind', '/api/admin/share/meta-set-primary']) {
    const res = await request(app.callback()).post(p).set(headers).set('Accept', 'application/json').send({})
    assert.ok(res.status < 500, `POST ${p} 缺参不应 5xx，实际 ${res.status}`)
  }
})

test('⑥ 占位：FAKE_NUMERIC_ID 用于 number 型路由参数形态校验', () => {
  assert.ok(FAKE_NUMERIC_ID > 0, '常量自检（保证本文件 import 完整性）')
})
