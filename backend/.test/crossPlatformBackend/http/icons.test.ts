/**
 * http 层：Icons controller（src/controller/Icons/index.ts）
 *
 * 覆盖：①GET /icons/list → 200 且返回分类数组（目录存在读目录 / 不存在返回空列表，均 200）；
 * ②cate 参数过滤形态 → 200。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/icons.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /icons/list → 200 且 data 为数组', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/icons/list').set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `图标列表应成功：${res.body.msg}`)
  assert.ok(Array.isArray(res.body.data), 'data 应为数组（图标分类列表）')
})

test('② 公开 GET /icons/list?cate=<分类> → 200 过滤形态不炸', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/icons/list?cate=__no_such_cate__')
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.ok(Array.isArray(res.body.data), 'data 仍应为数组（未知分类返回空）')
})
