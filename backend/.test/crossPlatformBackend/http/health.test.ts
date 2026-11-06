/**
 * http 层示范用例：/api/health（方案 §3 http/health.test.ts，Wave1 交付）
 *
 * 覆盖：①GET 200 + 存活证据契约；②安全头 nosniff（koa-helmet）；③404 兜底 + 统一响应契约；
 * ④OPTIONS 预检 204 + CORS 头；⑤HEAD 探活形态。
 *
 * 要点：supertest 打 app.callback() 不监听端口（WS 网关在 main.ts 挂载，天然不启动）；
 * 守卫 patchNetworkGuard({ allowLocal: true })——放行本地回环给 supertest，外网照拦（§6）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/health.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import log4js from 'log4js'
import { buildApp } from '../helpers/http'
import { patchNetworkGuard, restoreNetworkGuard } from '../helpers/no-network'

// http 层网络守卫：放行本地回环（supertest）与远程测试库主机（受控基础设施），
// 其余业务性外呼（爬虫/邮件/TG/外部 API）一律拦截（§6）
before(() => {
  patchNetworkGuard({
    allowLocal: true,
    allowHosts: [process.env.DATABASE_HOST].filter((h): h is string => Boolean(h))
  })
})

// 收尾：还原守卫 + 关闭 log4js 文件流（避免测试进程挂起）
after(async () => {
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

test('① GET /api/health → 200 且返回存活证据（status/uptime/timestamp）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/health').set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assert.equal(res.body.status, 'ok')
  assert.equal(typeof res.body.uptime, 'number')
  assert.equal(typeof res.body.timestamp, 'number')
})

test('② 安全头基线：X-Content-Type-Options: nosniff（koa-helmet 默认开启）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/health').set('Accept', 'application/json')

  assert.equal(res.headers['x-content-type-options'], 'nosniff', '必须携带 nosniff 防 MIME 嗅探')
})

test('③ 404 兜底：未知 API 路径 → 404 + 统一响应契约 { success:false, code:404 }', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/__no_such_route_wave1__')
    .set('Accept', 'application/json')

  assert.equal(res.status, 404)
  assert.equal(res.body.success, false)
  assert.equal(res.body.code, 404)
  assert.equal(typeof res.body.msg, 'string')
})

test('④ OPTIONS 预检：→ 204 + CORS 头放行 Authorization/Blade-Auth', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .options('/api/user/login')
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'Authorization, Blade-Auth, Content-Type')

  assert.equal(res.status, 204)
  const allowHeaders = String(res.headers['access-control-allow-headers'])
  assert.ok(allowHeaders.includes('Authorization'), '预检必须放行 Authorization 头')
  assert.ok(allowHeaders.includes('Blade-Auth'), '预检必须放行 Blade-Auth 头')
  const allowMethods = String(res.headers['access-control-allow-methods'])
  assert.ok(allowMethods.includes('POST'), '预检必须放行 POST 方法')
})

test('⑤ HEAD /api/health → 200（k8s/Cloudflare 探活 HEAD 形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).head('/api/health')

  assert.equal(res.status, 200)
})
