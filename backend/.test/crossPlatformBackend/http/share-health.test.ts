/**
 * http 层：ShareHealthController（src/controller/Share/ShareHealthController.ts，纯只读）
 *
 * 覆盖：①三个端点无 token → 401（latest/snapshots/abnormal-resources）；
 * ②admin 头 → 200（测试库健康快照表可为空）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-health.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 三个端点无 token → 401', async () => {
  const app = await buildApp()
  for (const p of ['/api/admin/share-health/latest', '/api/admin/share-health/snapshots', '/api/admin/share-health/abnormal-resources']) {
    const res = await request(app.callback()).get(p).set('Accept', 'application/json')
    assert.equal(res.status, 401, `GET ${p} 无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头三个端点 → 200（空表形态契约完整）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  for (const p of ['/api/admin/share-health/latest', '/api/admin/share-health/snapshots', '/api/admin/share-health/abnormal-resources']) {
    const res = await request(app.callback()).get(p).set(headers).set('Accept', 'application/json')
    assert.equal(res.status, 200, `GET ${p} admin 应 200，实际 ${res.status}`)
    assertEnvelope(res.body)
  }
})
