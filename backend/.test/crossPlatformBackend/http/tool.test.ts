/**
 * http 层：Tool controller（src/controller/Tool/index.ts）
 *
 * 覆盖：①POST /tool/translate 无 token → 401；②admin? translate 缺参 → 400（zod 拒绝，
 * 不触真实翻译 API）；③GET /tool/exchange-rates 属外呼触发型（汇率源站）——仅验证守卫下
 * 非 5xx 挂起，成功分支列入跳过清单；④GET /tool/illegal-request/list 无 token 401 + admin 200。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/tool.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① POST /tool/translate 无 token → 401', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/tool/translate')
    .set('Accept', 'application/json')
    .send({ keyword: 'hello' })

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② admin 头 POST /tool/translate 缺参 → 400（zod 拒绝，不触真实翻译 API）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/tool/translate')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('③ GET /tool/exchange-rates（外呼触发型）→ 非 5xx 且响应契约完整（守卫下成功分支跳过）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/tool/exchange-rates?base=CNY')
    .set('Accept', 'application/json')

  // 该端点真实执行会外呼汇率源站（no-network 守卫拦截后走 catch 兜底形态），
  // 只锁定"非 5xx + envelope 契约"，真实数据分支列入跳过清单
  assert.ok(res.status < 500, `汇率端点不应 5xx，实际 ${res.status}`)
  assertEnvelope(res.body)
})

test('④ GET /tool/illegal-request/list 无 token → 401；admin 头 → 200', async () => {
  const app = await buildApp()
  const anon = await request(app.callback())
    .get('/api/tool/illegal-request/list')
    .set('Accept', 'application/json')
  assert.equal(anon.status, 401, '无 token 应 401')

  const admin = await request(app.callback())
    .get('/api/tool/illegal-request/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
  assert.equal(admin.status, 200)
  assertEnvelope(admin.body)
})
