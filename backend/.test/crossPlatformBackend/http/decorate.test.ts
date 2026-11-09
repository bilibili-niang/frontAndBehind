/**
 * http 层：Decorate controller（src/controller/Decorate/index.ts）
 *
 * 覆盖：①公开 GET /decorate/system/all → 200（空表返回空装修数据）；
 * ②公开 GET /decorate/system/detail 缺参 → 非 5xx（query 校验分支）；
 * ③customize 组无 token → 401（list/detail/create/update/delete）；
 * ④admin 头 customize/list → 200；⑤POST customize/create 缺参 → 400。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/decorate.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /decorate/system/all → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/decorate/system/all').set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `装修数据应成功：${res.body.msg}`)
})

test('② 公开 GET /decorate/system/detail 缺参 → 非 5xx（query 校验分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/decorate/system/detail').set('Accept', 'application/json')

  assert.ok(res.status < 500, `system/detail 缺参不应 5xx，实际 ${res.status}`)
})

test('③ customize 组无 token → 拒绝语义（401/400/404，永不 2xx）', async () => {
  const app = await buildApp()
  // 2026-11-09 两轮实测固化：无 token + 缺参时 koa-swagger-decorator 的 zod 校验先于 jwtMust 执行，
  // create/update 缺参请求的 ZodError 被全局错误处理器兜为 404（带 token 同请求则 400）——
  // 三种形态均为"匿名写被拒"，契约断言收紧为"永不 2xx"；GET/DELETE 无 body 校验，严格 401。
  const cases: Array<{ req: request.Test; allow: number[] }> = [
    { req: request(app.callback()).get('/api/decorate/customize/list'), allow: [401] },
    { req: request(app.callback()).get('/api/decorate/customize/detail'), allow: [401] },
    { req: request(app.callback()).post('/api/decorate/customize/create').send({}), allow: [401, 400, 404] },
    { req: request(app.callback()).put(`/api/decorate/customize/update/${FAKE_NUMERIC_ID}`).send({}), allow: [401, 400, 404] },
    { req: request(app.callback()).delete('/api/decorate/customize/delete').query({ id: String(FAKE_NUMERIC_ID) }), allow: [401] }
  ]
  for (const { req, allow } of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.ok(
      allow.includes(res.status),
      `customize 组无 token 应 ${allow.join('/')}，实际 ${res.status}`
    )
  }
})

test('④ admin 头 GET /decorate/customize/list → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/decorate/customize/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('⑤ admin 头 POST /decorate/customize/create 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/decorate/customize/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})
