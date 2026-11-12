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
  // 默认 RESUME_PUBLIC_V2_ENABLED=false → body code=503、success:false（HTTP 仍是 200）
  assert.equal(res.body.success, false, '公开接口默认未启用应拒绝')
  assert.ok(String(res.body.msg).includes('未启用'), `拒绝文案应含「未启用」：${res.body.msg}`)
})

test('② 公开 GET /resume/public-detail/:id 假 ID → 200 契约完整（查无形态不炸）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/resume/public-detail/${fakeId('resume')}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ 公开 GET /resume/view/:id 假 ID → 404 语义（2026-11-12 扩展①公开分享，不受 SSG 开关限制）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/resume/view/${fakeId('resume')}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  // 不受 RESUME_PUBLIC_V2_ENABLED 影响：即使 SSG 关闭，view 也应正常响应（统一 404 语义防枚举）
  assert.equal(res.body.success, false, '假 ID 应查无')
  assert.equal(res.body.code, 404, `应 404 语义防枚举，实际 code=${res.body.code}`)
  assert.ok(String(res.body.msg).includes('不存在'), `文案应含「不存在」：${res.body.msg}`)
})
