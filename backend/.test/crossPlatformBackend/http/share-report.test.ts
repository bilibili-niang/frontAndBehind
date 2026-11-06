/**
 * http 层：ShareReportController（src/controller/Share/ShareReportController.ts）
 *
 * 覆盖：①POST /share/report 缺参 → 400（SubmitReportReq zod 拒绝；该端点带 registerRateLimit，
 * 用例数控制在窗口内，不触发 429）；②GET /share/report/list 无 token → 401；
 * ③admin 头 list → 200 + summary → 200；④POST handle 缺参 → 400。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-report.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 POST /share/report 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/report')
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('② GET /share/report/list 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/share/report/list')
    .set('Accept', 'application/json')

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('③ admin 头 GET /share/report/list + /share/report/summary → 200', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/share/report/list?current=1&size=10', '/api/share/report/summary']) {
    const res = await request(app.callback()).get(p).set(headers).set('Accept', 'application/json')
    assert.equal(res.status, 200, `GET ${p} admin 应 200，实际 ${res.status}`)
    assertEnvelope(res.body)
  }
})

test('④ admin 头 POST /share/report/handle 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/report/handle')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})
