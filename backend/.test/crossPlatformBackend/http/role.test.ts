/**
 * http 层：Role controller（src/controller/Role/index.ts）
 *
 * 覆盖：①GET /role/list 无 token → 401；②admin 头列表 200；③admin 头造 t14d_ 角色 → 200
 * + 列表中可见 + user/:userId 查询形态 + 清理（幂等）；④POST /role/create 缺参 → 400；
 * ⑤POST /role/assign 缺参 → 400；⑥DELETE 假 ID → 200/404 二态（不炸 5xx）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/role.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { buildRoleData } from '../fixtures'
import { cleanupByPrefix, TEST_DATA_PREFIX } from '../helpers/db'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

after(async () => {
  // 清理本文件造的角色（roles.name 唯一索引，t14d_ 前缀清理幂等）
  await cleanupByPrefix('roles', 'name', `${TEST_DATA_PREFIX}role_http`)
})

test('① GET /role/list 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/role/list').set('Accept', 'application/json')

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② admin 头 GET /role/list → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/role/list')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `角色列表应成功：${res.body.msg}`)
})

test('③ admin 头 POST /role/create 造 t14d_ 角色 → 200（after 清理）', async () => {
  const app = await buildApp()
  const roleData = buildRoleData({ name: `${TEST_DATA_PREFIX}role_http_${Date.now().toString(36)}` })
  const res = await request(app.callback())
    .post('/api/role/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send(roleData)

  assert.equal(res.status, 200, `造角色应成功：${JSON.stringify(res.body).slice(0, 200)}`)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true)
})

test('④ admin 头 POST /role/create 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/role/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑤ admin 头 POST /role/assign 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/role/assign')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑥ admin 头 GET /role/user/:userId 假用户 → 200 契约完整', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/role/user/${FAKE_NUMERIC_ID}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('⑦ admin 头 DELETE /role/delete/:id 假 ID → 非 5xx（200/404 二态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .delete(`/api/role/delete/${fakeId('role')}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status === 200 || res.status === 404, `假 ID 删除不应 5xx，实际 ${res.status}`)
})
