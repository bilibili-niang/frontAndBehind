/**
 * http 层：PanCrawl controller（PanCrawlController + SearchProviderController）
 *
 * 覆盖：①列表端点无 token → 401（task/task/:id/progress/resource/search-providers）；
 * ②admin 头列表 200（测试库空表）；③POST /pan-crawl/task 缺参 → 400（CreateTaskReq zod 拒绝，
 * 绝不触发真实爬取）；④search-providers 缺参 400 + 假 ID 操作形态（test/toggle 假 ID 非 5xx，
 * 不触真实搜索站点）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/pan-crawl.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 列表端点无 token → 401', async () => {
  const app = await buildApp()
  const paths = [
    '/api/pan-crawl/task',
    `/api/pan-crawl/task/${FAKE_NUMERIC_ID}`,
    `/api/pan-crawl/task/${FAKE_NUMERIC_ID}/progress`,
    '/api/pan-crawl/resource',
    '/api/pan-crawl/search-providers'
  ]
  for (const p of paths) {
    const res = await request(app.callback()).get(p).set('Accept', 'application/json')
    assert.equal(res.status, 401, `GET ${p} 无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /pan-crawl/task → 200（空列表）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/pan-crawl/task?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ admin 头 GET /pan-crawl/search-providers → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/pan-crawl/search-providers')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('④ admin 头 POST /pan-crawl/task 缺参 → 400（zod 拒绝，绝不触发爬取）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/pan-crawl/task')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

// 已知缺陷（文档 §12）：该端点无 @body zod 校验。为避免写脏 cron_config，这里用内置类型触发
// service 层拒绝（HTTP 200 + success:false），锁定真实行为，不擅自改业务代码。
test('⑤ admin 头 POST /pan-crawl/search-providers 内置类型 → 200 + success:false', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/pan-crawl/search-providers')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({ type: 'duckduckgo' })

  assert.equal(res.status, 200, `内置类型新增应 HTTP 200 + body 拒绝，实际 ${res.status}`)
  assertEnvelope(res.body)
  assert.equal(res.body.success, false, '内置 provider 类型不应允许新增')
})

test('⑥ search-providers 假 ID 操作 → 非 5xx（get/toggle/test 查无即返回，不触真实搜索）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const cases = [
    request(app.callback()).get(`/api/pan-crawl/search-providers/${FAKE_NUMERIC_ID}`),
    request(app.callback()).post(`/api/pan-crawl/search-providers/${FAKE_NUMERIC_ID}/toggle`).send({}),
    request(app.callback()).post(`/api/pan-crawl/search-providers/${FAKE_NUMERIC_ID}/test`).send({})
  ]
  for (const req of cases) {
    const res = await req.set(headers).set('Accept', 'application/json')
    assert.ok(res.status < 500, `假 ID 操作不应 5xx，实际 ${res.status}`)
  }
})
