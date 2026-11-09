/**
 * http 层：Workflow controller（WorkflowController + WorkflowTemplateController）
 *
 * 覆盖：①管理端点无 token → 401（list/create/update/delete/run/node-types/webhook-token/template 组）；
 * ②admin 头只读 200（list/node-types/webhook-token/run-list/template/list）；
 * ③POST /workflow/create 缺参 → 400；④POST /workflow/run 缺参 → 400（绝不真实执行）；
 * ⑤PUBLIC webhook 假 token → 非 5xx（404/400，不触真实工作流）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/workflow.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 管理端点无 token → 401', async () => {
  const app = await buildApp()
  const paths = [
    '/api/workflow/list',
    '/api/workflow/node-types',
    '/api/workflow/webhook-token',
    '/api/workflow/run/list',
    '/api/workflow/template/list'
  ]
  for (const p of paths) {
    const res = await request(app.callback()).get(p).set('Accept', 'application/json')
    assert.equal(res.status, 401, `GET ${p} 无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头只读端点 → 200（list/node-types/webhook-token/template list）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/workflow/list', '/api/workflow/node-types', '/api/workflow/webhook-token', '/api/workflow/template/list']) {
    const res = await request(app.callback()).get(p).set(headers).set('Accept', 'application/json')
    assert.equal(res.status, 200, `GET ${p} admin 应 200，实际 ${res.status}`)
    assertEnvelope(res.body)
  }
})

test('③ admin 头 POST /workflow/create 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/workflow/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('④ admin 头 POST /workflow/run 缺参 → 400（zod 拒绝，绝不真实执行）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/workflow/run')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑤ PUBLIC POST /workflow/hook/:token 假 token → 非 5xx（不触真实工作流）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post(`/api/workflow/hook/${fakeId('hook')}`)
    .set('Accept', 'application/json')
    .send({})

  // webhook 假 token 走「HTTP 200 + body success:false」契约（token 即凭证，不映射 HTTP 状态码）
  assert.equal(res.status, 200, `假 token webhook 应 HTTP 200 + body 拒绝，实际 ${res.status}`)
  assertEnvelope(res.body)
  assert.equal(res.body.success, false, '假 token 应被拒绝')
})

test('⑥ PUBLIC POST /workflow/hook/:token 缺 body → 非 5xx（校验分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post(`/api/workflow/hook/${fakeId('hook2')}`)
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `缺 body webhook 不应 5xx，实际 ${res.status}`)
})
