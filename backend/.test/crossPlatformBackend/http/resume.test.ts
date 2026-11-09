/**
 * http 层：Resume controller（Resume/index.ts 管理 + ResumeAiController）
 *
 * 覆盖：①简历管理组无 token → 401（create/list/detail/update/delete）；
 * ②JWT 组 admin 头 → 200（list/detail 假 ID）；③POST /resume/create 缺参 → 400（zod 拒绝）；
 * ④POST /resume-ai/summary/:id 无 token → 401（AI 触发型，仅测 401 分支）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/resume.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 简历管理组无 token → 401（create/list/detail/update/delete）', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).post('/api/resume/create').send({ userId: 't14d_user', data: {} }),
    request(app.callback()).get('/api/resume/list'),
    request(app.callback()).get(`/api/resume/detail/${FAKE_NUMERIC_ID}`),
    request(app.callback()).put(`/api/resume/update/${FAKE_NUMERIC_ID}`).send({}),
    request(app.callback()).delete(`/api/resume/delete/${FAKE_NUMERIC_ID}`)
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /resume/list → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/resume/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `简历列表应成功：${res.body.msg}`)
})

test('③ admin 头 POST /resume/create 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/resume/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('④ admin 头 GET /resume/detail/:id 假 ID → 非 5xx（查无形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/resume/detail/${fakeId('resume')}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 ID 详情不应 5xx，实际 ${res.status}`)
})

test('⑤ POST /resume-ai/summary/:id 无 token → 401（AI 触发型只测 401 分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post(`/api/resume-ai/summary/${FAKE_NUMERIC_ID}`)
    .set('Accept', 'application/json')
    .send({})

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})
