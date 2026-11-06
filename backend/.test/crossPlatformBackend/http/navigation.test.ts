/**
 * http 层：Navigation controller（src/controller/Navigation/index.ts）
 *
 * 覆盖：①公开 GET /navigation/actived → 200（DB 造 t14d_ 数据 + 清理）；
 * ②公开 GET /navigation/detail → 200；③管理写端点无 token → 401；
 * ④admin 头 GET /navigation/list → 200 分页契约；⑤admin 头 POST /navigation/create 缺参 → 400。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/navigation.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { buildNavigationData } from '../fixtures'
import { getSeq, cleanupByPrefix, TEST_DATA_PREFIX } from '../helpers/db'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

// 本文件造的导航数据 scene 统一前缀，after 统一清理（幂等：重复执行亦无残留）
const SCENE_PREFIX = `${TEST_DATA_PREFIX}nav_scene_http`
let createdScene = ''
let createdId = ''

after(async () => {
  await cleanupByPrefix('navigation', 'scene', SCENE_PREFIX)
})

before(async () => {
  // 造一条激活导航（fixtures 唯一化默认值），供公开 actived/detail 端点查询
  const seq = await getSeq()
  const navModule = await import('../../../apps/crossPlatformBackend/src/schema/navigation')
  const data = buildNavigationData({
    scene: `${SCENE_PREFIX}_${Date.now().toString(36)}`,
    name: `${TEST_DATA_PREFIX}nav_http_${Date.now().toString(36)}`
  })
  const created = await seq.getRepository(navModule.default).create(data as never)
  createdScene = data.scene
  createdId = String((created as { id?: unknown }).id ?? '')
})

test('① 公开 GET /navigation/actived?scene=<造数> → 200 且返回激活配置', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/navigation/actived?scene=${createdScene}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `查询激活导航应成功：${res.body.msg}`)
  assert.ok(res.body.data, '激活导航应有数据')
})

test('② 公开 GET /navigation/actived 不存在的 scene → 200 契约完整（success:false 或空数据）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/navigation/actived?scene=${fakeId('no_scene')}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('③ 公开 GET /navigation/detail?id=<造数> → 200 且返回该导航', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/navigation/detail?id=${createdId}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `详情查询应成功：${res.body.msg}`)
})

test('④ 管理写端点无 token → 401（请求带合法参数先过 zod 才能撞到 jwtMust）', async () => {
  const app = await buildApp()
  const cases = [
    // create：name/scene 合法（缺参会被 zod 先拦成 404，轮不到鉴权）
    request(app.callback())
      .post('/api/navigation/create')
      .send({ name: `${TEST_DATA_PREFIX}nav_authz_${Date.now().toString(36)}`, scene: fakeId('authz_scene') }),
    // update：body 字段全 optional，空对象即合法
    request(app.callback()).put(`/api/navigation/${FAKE_NUMERIC_ID}`).send({}),
    // delete：id query 合法
    request(app.callback()).delete('/api/navigation/delete').query({ id: fakeId('del') })
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('⑤ admin 头 GET /navigation/list → 200 分页契约（records/total/current/size）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/navigation/list?current=1&size=10')
    .set(adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `列表查询应成功：${res.body.msg}`)
  assert.ok('records' in (res.body.data ?? {}), 'data 应含 records')
  assert.ok('total' in (res.body.data ?? {}), 'data 应含 total')
})

test('⑥ admin 头 POST /navigation/create 缺必填字段 → 400（koa-swagger-decorator zod 拒绝形态：400 空 body）', async () => {
  // 实测口径（probe-errors.ts 探测固定）：koa-swagger-decorator 的 zod 校验失败返回
  // HTTP 400 + 空 body，且校验先于鉴权中间件（合参无 token 才能撞到 401）。
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/navigation/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assert.equal(res.status, 400, `缺参应 400（zod 拒绝形态），实际 ${res.status}`)
})
