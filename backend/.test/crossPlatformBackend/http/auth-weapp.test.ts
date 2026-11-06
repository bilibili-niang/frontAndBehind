/**
 * http 层：AuthWeapp controller（src/controller/AuthWeapp/index.ts）
 *
 * 覆盖：①POST /auth/weapp/login 缺 code → 400（zod 拒绝，绝不外呼微信 jscode2session）；
 * ②POST /auth/weapp/bind 缺参 → 400（同上）；真实微信登录链路列入跳过清单。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/auth-weapp.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① POST /auth/weapp/login 缺 code → 400（zod 拒绝，不外呼微信）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/auth/weapp/login')
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('② POST /auth/weapp/bind 缺参 → 400（zod 拒绝，不外呼微信）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/auth/weapp/bind')
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})
