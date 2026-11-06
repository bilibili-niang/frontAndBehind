/**
 * http 层：static router（src/router/static/index.ts，默认头像 PNG）
 *
 * 覆盖：①GET /api/defaultAvatar.png → 200 且 Content-Type 为 image/png；
 * ②响应体为合法 PNG 魔数（内联 base64 占位图）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/static.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /api/defaultAvatar.png → 200 且 image/png', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/defaultAvatar.png')

  assert.equal(res.status, 200)
  assert.ok(
    String(res.headers['content-type']).includes('image/png'),
    `Content-Type 应为 image/png，实际 ${res.headers['content-type']}`
  )
})

test('② 响应体为合法 PNG（魔数 89504E47）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/defaultAvatar.png')

  const buf = res.body as Buffer
  assert.ok(Buffer.isBuffer(buf) && buf.length > 0, '响应体应为非空 Buffer')
  assert.equal(buf[0], 0x89, 'PNG 魔数首字节 0x89')
  assert.equal(buf[1], 0x50, 'PNG 魔数字节 P')
  assert.equal(buf[2], 0x4e, 'PNG 魔数字节 N')
  assert.equal(buf[3], 0x47, 'PNG 魔数字节 G')
})
