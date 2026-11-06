/**
 * http 层：WeatherForGaode controller（src/controller/WeatherForGaode/index.ts）
 *
 * 覆盖：①GET /weather/gaode 无 token → 401（不触高德 API）；
 * ②带 token 缺参 → 非 5xx（参数校验分支，真实天气查询会外呼高德——列入跳过清单）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/weather.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /weather/gaode 无 token → 401（不触高德 API）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/weather/gaode').set('Accept', 'application/json')

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('② admin 头缺参 → 非 5xx（参数校验分支；真实查询会外呼高德，成功分支跳过）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/weather/gaode')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `缺参不应 5xx，实际 ${res.status}`)
})
