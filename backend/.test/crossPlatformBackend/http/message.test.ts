/**
 * http 层：Message controller（src/controller/message/MessageController.ts）
 *
 * 覆盖：①全部端点无 token → 401（list/unread-count/read/read-all/clear-read/task-log）；
 * ②admin 头 list/unread-count → 200；③read 缺参 → 400；④read-all/clear-read admin 头 → 200
 * （无数据也成功）；⑤task-log 假 jobId → 非 5xx。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/message.test.ts）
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
  const cases = [
    request(app.callback()).get('/api/message/list'),
    request(app.callback()).get('/api/message/unread-count'),
    request(app.callback()).post('/api/message/read').send({ ids: ['t14d_msg_1'] }),
    request(app.callback()).post('/api/message/read-all').send({}),
    request(app.callback()).post('/api/message/clear-read').send({}),
    request(app.callback()).get(`/api/message/task-log/${fakeId('job')}`)
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /message/list → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/message/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `消息列表应成功：${res.body.msg}`)
})

test('③ admin 头 GET /message/unread-count → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/message/unread-count')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('④ admin 头 POST /message/read 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/message/read')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑤ admin 头 POST /message/read-all、/message/clear-read → 200（空数据幂等成功）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/message/read-all', '/api/message/clear-read']) {
    const res = await request(app.callback()).post(p).set(headers).set('Accept', 'application/json').send({})
    assert.equal(res.status, 200, `POST ${p} 应 200，实际 ${res.status}`)
  }
})

test('⑥ admin 头 GET /message/task-log/:jobId 假 ID → 非 5xx', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/message/task-log/${fakeId('job')}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 jobId 不应 5xx，实际 ${res.status}`)
})
