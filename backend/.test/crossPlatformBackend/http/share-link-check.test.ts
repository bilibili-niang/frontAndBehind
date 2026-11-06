/**
 * http 层：ShareLinkCheckController（src/controller/Share/ShareLinkCheckController.ts）
 *
 * 覆盖：①POST /share/link-check 无 token → 401（触发型：真实检查会外呼网盘探测链接有效性）；
 * ②admin/JWT 组缺参 → 非 5xx（校验分支，不触真实外呼检查）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-link-check.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① POST /share/link-check 无 token → 401（触发型只测鉴权分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/link-check')
    .set('Accept', 'application/json')
    .send({})

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② 带鉴权头缺参 → 非 5xx（校验分支，不触真实外呼检查）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/link-check')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assert.ok(res.status < 500, `缺参不应 5xx，实际 ${res.status}`)
})
