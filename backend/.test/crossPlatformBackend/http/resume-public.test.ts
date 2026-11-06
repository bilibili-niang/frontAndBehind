/**
 * http 层：Resume PublicController（src/controller/Resume/PublicController.ts）
 *
 * 覆盖：①GET /resume/public-list → 200 分页契约（公开，测试库空表返回空列表）；
 * ②GET /resume/public-detail/:id 假 ID → 200 + success:false（查无形态）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/resume-public.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /resume/public-list → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/resume/public-list?current=1&size=10')
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `公开简历列表应成功：${res.body.msg}`)
})

test('② 公开 GET /resume/public-detail/:id 假 ID → 200 契约完整（查无形态不炸）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/resume/public-detail/${fakeId('resume')}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})
