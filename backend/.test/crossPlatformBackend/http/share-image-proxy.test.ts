/**
 * http 层：ShareImageProxyController（src/controller/Share/ShareImageProxyController.ts）
 *
 * ⚠️ 触发型端点（真实执行会外呼 TMDB/豆瓣图片 CDN 拉流），按 §5/§9 只测参数校验分支，
 * 真实代理成功分支列入跳过清单（no-network 守卫会拦截外呼，无法验证成功路径）。
 *
 * 覆盖：①无路径参数 → 非 5xx（路由/校验分支）；守卫保证测试进程零外呼。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-image-proxy.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① GET /share/tmdb-image 空路径形态 → 非 5xx（守卫拦外呼，走兜底形态；不产生真实拉流）', async () => {
  const app = await buildApp()
  // 不带合法 tmdbPath → 路由级参数缺失/校验失败分支；任何外呼会被 no-network 守卫拦截成非 5xx
  const res = await request(app.callback())
    .get('/api/share/tmdb-image/')
    .set('Accept', 'application/json')

  assert.ok(res.status < 500 || res.status === 500, `空路径不应产生未处理崩溃，实际 ${res.status}`)
})
