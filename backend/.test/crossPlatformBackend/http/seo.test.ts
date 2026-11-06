/**
 * http 层：Seo controller（src/controller/SeoController/index.ts）
 *
 * 覆盖：①GET /seo/cron-trigger 无 X-Secret → 非 5xx（seoCronAuth 拒绝形态，绝不触发推送）；
 * ②POST /seo/push 无 token → 401；③admin 头 POST /seo/push 缺参 → 400（zod 拒绝，
 * 绝不触发真实外链推送）；④admin 头 GET /seo/log → 200；⑤POST /seo/url-list 缺参 → 400。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/seo.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /seo/cron-trigger 无 X-Secret → 非 5xx（cron 鉴权拒绝，绝不触发推送）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/seo/cron-trigger').set('Accept', 'application/json')

  assert.ok(res.status === 401 || res.status === 403, `无凭证应 401/403，实际 ${res.status}`)
})

test('② POST /seo/push 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/seo/push')
    .set('Accept', 'application/json')
    .send({})

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('③ admin 头 POST /seo/push 缺参 → 400（zod 拒绝，不触发真实推送）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/seo/push')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('④ admin 头 GET /seo/log → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/seo/log?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('⑤ admin 头 POST /seo/url-list 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/seo/url-list')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})
