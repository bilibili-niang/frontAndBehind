/**
 * http 层：ShareReviewController（src/controller/Share/ShareReviewController.ts，纯只读）
 *
 * 覆盖：①summary/list 无 token → 401；②admin 头 → 200。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-review.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① summary/list 无 token → 401', async () => {
  const app = await buildApp()
  for (const p of ['/api/admin/share/review/summary', '/api/admin/share/review/list']) {
    const res = await request(app.callback()).get(p).set('Accept', 'application/json')
    assert.equal(res.status, 401, `GET ${p} 无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 summary/list → 200', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/admin/share/review/summary', '/api/admin/share/review/list?current=1&size=10']) {
    const res = await request(app.callback()).get(p).set(headers).set('Accept', 'application/json')
    assert.equal(res.status, 200, `GET ${p} admin 应 200，实际 ${res.status}`)
    assertEnvelope(res.body)
  }
})
