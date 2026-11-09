/**
 * http 层：PlayHistory controller（src/controller/PlayHistoryController.ts）
 *
 * 覆盖：①全部端点无 token → 401（report/list/progress/:id/clear）；
 * ②admin 头 list/progress → 200（测试库空表）；③report 缺参 → 400；
 * ④DELETE 假 ID / clear 空数据 → 非 5xx 幂等形态。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/play-history.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 全部端点无 token → 401', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).post('/api/play-history/report').send({
      shareId: 'a'.repeat(32),
      fid: 't14d_fid',
      position: 0
    }),
    request(app.callback()).get('/api/play-history/list'),
    request(app.callback()).get('/api/play-history/progress'),
    request(app.callback()).delete(`/api/play-history/${FAKE_NUMERIC_ID}`),
    request(app.callback()).delete('/api/play-history')
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /play-history/list → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/play-history/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ admin 头 GET /play-history/progress 缺参 → 非 5xx（query 校验分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/play-history/progress')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `progress 缺参不应 5xx，实际 ${res.status}`)
})

test('④ admin 头 POST /play-history/report 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/play-history/report')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑤ admin 头 DELETE /play-history/:id 假 ID → 非 5xx（幂等删除形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .delete(`/api/play-history/${FAKE_NUMERIC_ID}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 ID 删除不应 5xx，实际 ${res.status}`)
})

test('⑥ admin 头 DELETE /play-history 清空自己 → 200（空数据幂等）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .delete('/api/play-history')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
})
