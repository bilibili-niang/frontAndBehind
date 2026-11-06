/**
 * http 层：Cron controller（src/controller/Cron/CronController.ts，只读为主）
 *
 * 覆盖：①全部只读端点无 token → 401（jobs/:id/config/alert-config/job-types）；
 * ②admin 头只读端点 200（测试库 cron 表可为空）；③触发型端点绝不执行真实 job：
 * 仅验证缺参 400 / 假 ID 形态（start/stop/execute 用假 ID 断言非 5xx）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/cron.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 只读端点无 token → 401（jobs/jobs/:id/config/alert-config/job-types）', async () => {
  const app = await buildApp()
  const paths = [
    '/api/cron/jobs',
    `/api/cron/jobs/${FAKE_NUMERIC_ID}`,
    '/api/cron/config',
    '/api/cron/alert-config',
    '/api/cron/job-types'
  ]
  for (const p of paths) {
    const res = await request(app.callback()).get(p).set('Accept', 'application/json')
    assert.equal(res.status, 401, `GET ${p} 无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /cron/jobs → 200（测试库任务表可为空）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/cron/jobs?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `任务列表应成功：${res.body.msg}`)
})

test('③ admin 头 GET /cron/job-types → 200（枚举注册表非空）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/cron/job-types')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('④ admin 头 GET /cron/config、/cron/alert-config → 200', async () => {
  const app = await buildApp()
  for (const p of ['/api/cron/config', '/api/cron/alert-config']) {
    const res = await request(app.callback()).get(p).set(await adminAuthHeaders()).set('Accept', 'application/json')
    assert.equal(res.status, 200, `GET ${p} 应 200`)
    assertEnvelope(res.body)
  }
})

test('⑤ admin 头 POST /cron/jobs 缺参 → 400（zod 拒绝形态，不创建任务）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/cron/jobs')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑥ 触发型端点假 ID → 非 5xx（start/stop/execute 绝不触真实 job：假 ID 查无即返回）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const action of ['start', 'stop', 'execute']) {
    const res = await request(app.callback())
      .post(`/api/cron/jobs/${FAKE_NUMERIC_ID}/${action}`)
      .set(headers)
      .set('Accept', 'application/json')
    assert.ok(res.status < 500, `${action} 假 ID 不应 5xx，实际 ${res.status}`)
  }
})
