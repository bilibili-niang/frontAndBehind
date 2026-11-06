/**
 * http 层：Permission controller（src/controller/Permission/index.ts）
 *
 * 覆盖：①GET /permission/current 无 token → 401；②admin 头 → 200 返回权限集合。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/permission.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /permission/current 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/permission/current').set('Accept', 'application/json')

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② admin 头 GET /permission/current → 200 且返回权限数据', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/permission/current')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `权限查询应成功：${res.body.msg}`)
  assert.ok(res.body.data !== undefined, 'data 应有权限集合（admin 可为空数组/对象）')
})
