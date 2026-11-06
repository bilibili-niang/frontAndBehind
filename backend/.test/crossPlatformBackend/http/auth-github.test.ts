/**
 * http 层：AuthGithub controller（src/controller/AuthGithub/index.ts）
 *
 * 覆盖：①GET /auth/github/config → 200（配置探测，读本地配置无外呼，enabled 布尔）；
 * ②GET /auth/github 未配置 → 302 本地回跳（redirects(0) 禁跟随，绝不外呼 GitHub）；
 * ③bind/bind-status 无 token → 401；④GET /auth/github/exchange 缺 ticket → 非 5xx。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/auth-github.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /auth/github/config → 200 且返回 enabled 布尔（无外呼）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/auth/github/config').set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(typeof res.body.data?.enabled, 'boolean', 'data.enabled 应为布尔')
})

test('② 公开 GET /auth/github 授权入口 → 302 本地回跳（redirects(0)，未配置不外呼 GitHub）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/auth/github')
    .redirects(0) // 禁止跟随重定向：任何 302 都必须是本地地址，绝不外呼
    .set('Accept', 'application/json')

  assert.equal(res.status, 302, `未配置应 302 回跳，实际 ${res.status}`)
  const location = String(res.headers.location ?? '')
  const isExternal = /^https?:\/\/(github\.com|github\.usercontent)/i.test(location)
  assert.ok(!isExternal, `302 目标绝不能是 GitHub 外域，实际 ${location}`)
})

test('③ POST /auth/github/bind 无 token → 401；GET /auth/github/bind-status 无 token → 401', async () => {
  const app = await buildApp()
  const bind = await request(app.callback())
    .post('/api/auth/github/bind')
    .set('Accept', 'application/json')
    .send({})
  assert.equal(bind.status, 401, `bind 无 token 应 401，实际 ${bind.status}`)

  const status = await request(app.callback())
    .get('/api/auth/github/bind-status')
    .set('Accept', 'application/json')
  assert.equal(status.status, 401, `bind-status 无 token 应 401，实际 ${status.status}`)
})

test('④ admin 头 GET /auth/github/bind-status → 200 契约完整', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/auth/github/bind-status')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('⑤ 公开 GET /auth/github/exchange 缺 ticket → 非 5xx（校验分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/auth/github/exchange')
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `exchange 缺参不应 5xx，实际 ${res.status}`)
})

test('⑥ 公开 GET /auth/github/callback 缺参 → 非 5xx（校验分支，不外呼换 token）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/auth/github/callback')
    .redirects(0)
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `callback 缺参不应 5xx，实际 ${res.status}`)
})
