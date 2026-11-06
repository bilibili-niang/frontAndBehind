/**
 * http 层：User controller（src/controller/User/index.ts）
 *
 * 覆盖：①登录成功 → 200 + token 契约；②错误密码 → HTTP 200 + success:false（catch 兜底形态）；
 * ③GET /user/list 无 token → 401；④admin 头列表 200 + 分页契约 + admin 用户在列；
 * ⑤PUT /user/status 合参无 token → 401；⑥admin 头 POST /user/create 缺参 → 400（zod 形态）；
 * ⑦register 限流联动：连续 6 次同账号注册，第 6 次 → 429 + Retry-After（registerRateLimit 默认 max=5），
 *   造数 t14d_ 前缀 + after 双表清理（幂等）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/user.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { getSeq, TEST_DATA_PREFIX } from '../helpers/db'
import { guardHooks, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① POST /user/login 正确账号 → 200 + token 契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/user/login')
    .set('Accept', 'application/json')
    .send({ account: 'admin', password: '123456' })

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `admin 登录应成功：${res.body.msg}`)
  assert.ok(typeof res.body.data?.token === 'string' && res.body.data.token.length > 20, '应返回 JWT token')
})

test('② POST /user/login 错误密码 → HTTP 200 + success:false（catch 兜底形态，不抛 5xx）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/user/login')
    .set('Accept', 'application/json')
    .send({ account: 'admin', password: '__wrong_password__' })

  assert.equal(res.status, 200, '登录失败走 catch 兜底，HTTP 仍为 200')
  assert.equal(res.body.success, false)
  assert.ok(typeof res.body.msg === 'string' && res.body.msg.length > 0, '应有错误 msg')
})

test('③ GET /user/list 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/user/list').set('Accept', 'application/json')

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('④ admin 头 GET /user/list → 200 分页契约且 seed admin 在列', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/user/list?current=1&size=20')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true)
  const data = res.body.data ?? {}
  assert.ok(Array.isArray(data.records), 'data.records 应为数组')
  assert.ok(typeof data.total === 'number', 'data.total 应为数字')
  const hasAdmin = data.records.some((u: { userName?: string }) => u.userName === 'admin')
  assert.ok(hasAdmin, 'seed admin 应出现在用户列表')
})

test('⑤ PUT /user/status 合参无 token → 401（先过 zod 再撞 jwtMust+roleMust）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .put('/api/user/status')
    .set('Accept', 'application/json')
    .send({ id: String(FAKE_NUMERIC_ID), status: 1 })

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('⑥ admin 头 POST /user/create 缺参 → 400（zod 拒绝形态：400 空 body）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/user/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('⑦ POST /user/register 连续 6 次同账号 → 第 6 次 429 + Retry-After（registerRateLimit max=5 联动）', async () => {
  const app = await buildApp()
  // userName 约束 2-10 位：t14d_ 前缀 + 5 位短后缀，清理按 t14d_% 前缀
  const regName = `${TEST_DATA_PREFIX}${Date.now().toString(36).slice(-5)}`.slice(0, 10)
  const regEmail = `${regName}@test.local`
  const statuses: number[] = []
  let saw429 = false

  for (let i = 0; i < 6; i++) {
    const res = await request(app.callback())
      .post('/api/user/register')
      .set('Accept', 'application/json')
      .send({ userName: regName, email: regEmail, password: '123456' })
    statuses.push(res.status)
    if (res.status === 429) {
      saw429 = true
      const retryAfter = Number(res.headers['retry-after'] ?? 0)
      assert.ok(retryAfter >= 1, `429 应携带 Retry-After ≥1，实际 ${res.headers['retry-after']}`)
      assert.equal(res.body.code, 429, '429 响应体 code 应为 429')
      break // 触发 429 即终止，避免污染窗口内后续用例
    }
    // 前 5 次：HTTP 200 形态（第 1 次注册成功，第 2-5 次用户名已存在走 catch 兜底）
    assert.equal(res.status, 200, `第 ${i + 1} 次应为 HTTP 200（成功或 catch 兜底），实际 ${res.status}`)
  }

  assert.ok(saw429, `连续注册应在 6 次内触发限流 429，实际状态序列：${statuses.join(',')}`)

  // 清理本次注册写入（幂等：双表按前缀删，user_roles 依赖 user id 关联删除）
  const seq = await getSeq()
  await seq.query(
    `DELETE FROM \`user_roles\` WHERE \`userId\` IN (SELECT \`id\` FROM \`user\` WHERE \`userName\` LIKE :prefix)`,
    { replacements: { prefix: `${TEST_DATA_PREFIX}%` } }
  )
  await seq.query(`DELETE FROM \`user\` WHERE \`userName\` LIKE :prefix`, {
    replacements: { prefix: `${TEST_DATA_PREFIX}%` }
  })
})
