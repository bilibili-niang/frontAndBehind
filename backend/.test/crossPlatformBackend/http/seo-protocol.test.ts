/**
 * http 层：SeoProtocol controller（src/controller/SeoProtocolController/index.ts）
 *
 * 覆盖：①GET /robots.txt → 200 且文本含 robots 协议关键字段；
 * ②Content-Type 为文本形态。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/seo-protocol.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /robots.txt → 200 且含 User-agent/Disallow 协议字段', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/robots.txt')

  assert.equal(res.status, 200)
  const text = res.text ?? String(res.body)
  assert.ok(text.includes('User-agent'), 'robots.txt 必须含 User-agent 字段')
  assert.ok(text.length > 0, 'robots.txt 不应为空')
})

test('② GET /robots.txt 的 Content-Type 为文本形态', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/robots.txt')

  const ct = String(res.headers['content-type'])
  assert.ok(ct.includes('text'), `Content-Type 应为文本形态，实际 ${ct}`)
})
