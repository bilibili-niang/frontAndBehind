/**
 * http 层：SeoSitemap controller（src/controller/Share/SeoSitemapController/index.ts）
 *
 * 覆盖：①公开 GET /sitemap.xml → 200；②响应为 XML 形态（无外呼：数据来自测试库，
 * 空库返回空 sitemap 骨架亦算通过）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/seo-sitemap.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 公开 GET /sitemap.xml → 200', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/sitemap.xml')

  assert.equal(res.status, 200)
})

test('② GET /sitemap.xml 响应为 XML 形态（urlset/sitemapindex 骨架或空体）', async () => {
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/sitemap.xml')

  const text = res.text ?? String(res.body ?? '')
  const looksXml =
    text.includes('<?xml') || text.includes('<urlset') || text.includes('<sitemapindex') || text.length === 0
  assert.ok(looksXml, `响应应为 sitemap XML 骨架，实际前 120 字符：${text.slice(0, 120)}`)
})
