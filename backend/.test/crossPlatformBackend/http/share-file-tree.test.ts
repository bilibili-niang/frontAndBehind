/**
 * http 层：ShareFileTreeController（src/controller/Share/ShareFileTreeController.ts）
 *
 * 覆盖：①POST /share/file-tree/refresh 无 token → 401（触发型：真实刷新会外呼夸克，只测鉴权）；
 * ②GET play-url/play-stream 假 shareId → 非 5xx（假 ID 查无即返回，不外呼夸克）；
 * 真实 play-url 成功分支（外呼夸克 API）列入跳过清单。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-file-tree.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① POST /share/file-tree/refresh 无 token → 401（触发型只测鉴权分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/file-tree/refresh')
    .set('Accept', 'application/json')
    .send({})

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② GET play-url 假 shareId → 非 5xx（查无即返回，不外呼夸克）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/share/file-tree/play-url/${fakeId('share')}`)
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 shareId 不应 5xx，实际 ${res.status}`)
})

test('③ GET play-stream 假 shareId → 非 5xx（PUBLIC 端点查无形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/share/file-tree/play-stream/${fakeId('share')}`)
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 shareId 不应 5xx，实际 ${res.status}`)
})

test('④ admin 头 POST refresh 缺参 → 非 5xx（校验分支，不触真实刷新）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/share/file-tree/refresh')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assert.ok(res.status < 500, `refresh 缺参不应 5xx，实际 ${res.status}`)
})
