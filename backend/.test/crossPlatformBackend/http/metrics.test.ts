/**
 * http 层：Health/metrics controller（src/controller/Health/metrics.ts）
 *
 * 覆盖：①loopback 来源 GET /api/metrics → 200（METRICS_TOKEN 未配置时仅放行本地回环，
 * supertest 请求来自 127.0.0.1 → 放行）；②响应含 Prometheus 关键指标族。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/metrics.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① loopback GET /api/metrics → 200（未配 METRICS_TOKEN 时回环放行）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/metrics')

  assert.equal(res.status, 200, `回环来源应放行，实际 ${res.status}`)
})

test('② /api/metrics 响应含 Prometheus 指标族（http_requests_total 等）', async () => {
  const app = await buildApp()
  // 先打一个请求，确保计数器有样本再断言
  await request(app.callback()).get('/api/health')
  const res = await request(app.callback()).get('/api/metrics')

  assert.equal(res.status, 200)
  const text = res.text ?? String(res.body)
  assert.ok(text.includes('http_requests_total'), '必须含 http_requests_total 计数器')
})

test('③ /api/metrics 的 Content-Type 为 Prometheus 开放格式', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/metrics')

  const ct = String(res.headers['content-type'])
  assert.ok(
    ct.includes('text/plain') && ct.includes('version='),
    `Content-Type 应为 Prometheus 开放格式，实际 ${ct}`
  )
})
