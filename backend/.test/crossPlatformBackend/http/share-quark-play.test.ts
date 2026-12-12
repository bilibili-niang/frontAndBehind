/**
 * http 层：QuarkPlayController（src/controller/Share/QuarkPlayController.ts）
 *
 * 覆盖：①全部端点无 token → 401（config GET/PUT、folders、save——真实执行会外呼夸克）；
 * ②admin 头 GET quark-play-config → 200（读配置无外呼）；③quark-save 缺参 → 非 5xx（校验分支）。
 * folders 真实成功分支（外呼夸克列目录）列入跳过清单。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-quark-play.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 全部端点无 token → 401（真实执行会外呼夸克，只到鉴权层）', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).get('/api/admin/share/quark-play-config'),
    request(app.callback()).put('/api/admin/share/quark-play-config').send({ cookie: 't14d_cookie' }),
    request(app.callback()).get('/api/admin/share/quark-folders'),
    request(app.callback()).post('/api/admin/share/quark-save').send({
      shareId: 'a'.repeat(32),
      fids: ['t14d_fid'],
      toDirFid: '0'
    })
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('①b 匿名 GET play-url / play-stream 不再 401（公开播放契约）', async () => {
  const app = await buildApp()
  const sid = 'f'.repeat(32)
  // play-url：无 token 公开可达；假 shareId 在 service 层返回「资源不存在」，不应被鉴权层拦 401
  const urlRes = await request(app.callback())
    .get(`/api/share/file-tree/play-url/${sid}?fid=__fake_fid__`)
    .set('Accept', 'application/json')
  assert.equal(urlRes.status, 200, `匿名 play-url 应放行到业务层，实际 ${urlRes.status}`)
  assert.equal(urlRes.body.success, false)
  // play-stream：仍由 5 分钟票据保护；无票据 403
  const streamRes = await request(app.callback())
    .get(`/api/share/file-tree/play-stream/${sid}?fid=__fake_fid__`)
    .set('Accept', 'application/json')
  assert.equal(streamRes.status, 403, `无票据流请求应 403，实际 ${streamRes.status}`)
})

test('② admin 头 GET /admin/share/quark-play-config → 200（读本地配置，无外呼）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/admin/share/quark-play-config')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `夸克播放配置读取应成功：${res.body.msg}`)
})

test('③ admin 头 POST quark-save 缺参 → 非 5xx（校验分支，不外呼夸克）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/admin/share/quark-save')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assert.ok(res.status < 500, `quark-save 缺参不应 5xx，实际 ${res.status}`)
})

test('④ admin 头 GET quark-folders 假参 → 非 5xx（假 fid 查无/校验失败形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/admin/share/quark-folders?fid=__fake_folder__')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 fid 不应 5xx，实际 ${res.status}`)
})
