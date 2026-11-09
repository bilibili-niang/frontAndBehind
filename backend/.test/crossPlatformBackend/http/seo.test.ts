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

  // seoCronAuth 走「HTTP 200 + body code」契约：secret 未配置 50002，不匹配 40302
  assert.equal(res.status, 200, `cron 鉴权拒绝应 HTTP 200 + body code，实际 ${res.status}`)
  assertEnvelope(res.body)
  assert.equal(res.body.success, false, '无 X-Secret 应拒绝')
  assert.ok(
    [50002, 40302].includes(Number(res.body.code)),
    `拒绝码应为 50002/40302，实际 ${res.body.code}`
  )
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
    // engines 枚举非法 → zod 拒绝；空 body 合法会真实触发外链推送
    .send({ engines: ['t14d_invalid_engine'] })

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
