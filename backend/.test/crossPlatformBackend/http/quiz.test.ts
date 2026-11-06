/**
 * http 层：Quiz AiQuizController（src/controller/Quiz/AiQuizController.ts）
 *
 * 覆盖：①GET /ai-quiz/list 无 token → 401；②admin 头 list → 200；
 * ③PUBLIC POST /ai-quiz/start 缺参 → 400（zod 拒绝，绝不触真实 AI 生成）；
 * ④PUBLIC GET /ai-quiz/:id 假 ID → 200 契约完整（查无形态）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/quiz.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /ai-quiz/list 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/ai-quiz/list').set('Accept', 'application/json')

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② admin 头 GET /ai-quiz/list → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/ai-quiz/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ PUBLIC POST /ai-quiz/start 缺参 → 400（zod 拒绝，绝不触真实 AI 生成）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/ai-quiz/start')
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('④ PUBLIC GET /ai-quiz/:id 假 ID → 非 5xx（查无形态契约完整）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/ai-quiz/${fakeId('quiz')}`)
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 ID 不应 5xx，实际 ${res.status}`)
  if (res.status === 200) {
    assertEnvelope(res.body)
  }
})
