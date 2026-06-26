/**
 * SeoProtocolController 单元测试（Phase 2 新增）
 *
 * 覆盖范围：
 *  - GET /robots.txt
 *      1. production 环境：Allow / + Sitemap 声明
 *      2. development 环境：Disallow /
 *      3. 自定义 PUBLIC_BASE_URL 生效
 *      4. Cache-Control / Content-Type 响应头
 *      5. 缺失 NODE_ENV 时回退到 development（Disallow）
 *  - GET /sitemap.xml
 *      6. RESUME_PUBLIC_V2_ENABLED !== 'true' → 404
 *      7. 启用时：3 个静态路由 + N 个动态路由
 *      8. 静态路由 lastmod 是当天
 *      9. 动态路由 lastmod 来自 resume.updatedAt
 *     10. 动态路由 updatedAt 缺失时回退到当天
 *     11. XML 格式正确 + Content-Type / Cache-Control
 *     12. 动态路由超过 5000 条时截断（limit 透传）
 *
 * Mock 策略（与 SeoController.test.ts 保持一致）：
 *  - 手写 stubMethod / restoreAllStubs（无第三方 mock 库）
 *  - 切换 process.env.NODE_ENV / RESUME_PUBLIC_V2_ENABLED / PUBLIC_BASE_URL
 *  - 切环境前保存原始值，afterEach 恢复
 *
 * 测试运行器：tsx --test（与项目约定一致）
 *
 * @see AGENTS.md §10.1 测试文件统一放 .test/ 目录
 * @see .docs/06-24/seo后端化迁移实施记录.md §3.1
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

// ============ 依赖导入 ============
import { SeoProtocolController } from '@/controller/SeoProtocolController'
import { resumeRepository } from '@/repository/ResumeRepository'

// ============ Stub 工具 ============

interface StubSnapshot {
  obj: any
  prop: string
  original: any
}

const stubSnapshots: StubSnapshot[] = []

function stubMethod(obj: any, prop: string, fn: (...args: any[]) => any) {
  if (!stubSnapshots.find((s) => s.obj === obj && s.prop === prop)) {
    stubSnapshots.push({ obj, prop, original: obj[prop] })
  }
  obj[prop] = fn
}

function restoreAllStubs() {
  for (const { obj, prop, original } of stubSnapshots.reverse()) {
    if (original === undefined) {
      delete obj[prop]
    } else {
      obj[prop] = original
    }
  }
  stubSnapshots.length = 0
}

// ============ Mock Context 构造器 ============

function createMockCtx(overrides: Record<string, any> = {}): any {
  const ctx: any = {
    body: undefined,
    status: 200,
    type: undefined,
    set: (_k: string, _v: string) => {},
    ...overrides
  }
  return ctx
}

// 记录 set 调用的 helper（用于断言响应头）
function createTrackingCtx(overrides: Record<string, any> = {}): any {
  const headers: Record<string, string> = {}
  const ctx: any = {
    body: undefined,
    status: 200,
    type: undefined,
    set(k: string, v: string) {
      headers[k] = v
    },
    _headers: headers,
    ...overrides
  }
  return ctx
}

// ============ 环境变量工具 ============

interface EnvSnapshot {
  NODE_ENV?: string
  RESUME_PUBLIC_V2_ENABLED?: string
  PUBLIC_BASE_URL?: string
}

const envSnapshot: EnvSnapshot = {}

function setEnv(patch: EnvSnapshot) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) {
      delete process.env[k]
    } else {
      process.env[k] = v
    }
  }
}

function captureEnv() {
  envSnapshot.NODE_ENV = process.env.NODE_ENV
  envSnapshot.RESUME_PUBLIC_V2_ENABLED = process.env.RESUME_PUBLIC_V2_ENABLED
  envSnapshot.PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL
}

function restoreEnv() {
  for (const [k, v] of Object.entries(envSnapshot)) {
    if (v === undefined) {
      delete process.env[k]
    } else {
      process.env[k] = v
    }
  }
}

// ============ 测试 ============

describe('SeoProtocolController', () => {
  let controller: SeoProtocolController

  beforeEach(() => {
    controller = new SeoProtocolController()
    captureEnv()
  })

  afterEach(() => {
    restoreAllStubs()
    restoreEnv()
  })

  // ================================================================
  // 1. robots.txt - production 环境
  // ================================================================

  describe('robots() - production', () => {
    it('1) NODE_ENV=production：返 Allow: / + Sitemap 声明', async () => {
      setEnv({ NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://prod.com' })

      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)

      assert.match(ctx.body, /User-agent: \*/)
      assert.match(ctx.body, /Allow: \//)
      assert.match(ctx.body, /Sitemap: https:\/\/prod\.com\/sitemap\.xml/)
      assert.match(ctx.body, /SuperUtils - Production/)
    })

    it('2) production 默认 PUBLIC_BASE_URL 缺失时：Sitemap 指向 https://your-domain.com', async () => {
      setEnv({ NODE_ENV: 'production' })
      delete process.env.PUBLIC_BASE_URL

      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)

      assert.match(ctx.body, /Sitemap: https:\/\/your-domain\.com\/sitemap\.xml/)
    })
  })

  // ================================================================
  // 2. robots.txt - 非 production 环境
  // ================================================================

  describe('robots() - non-production', () => {
    it('3) NODE_ENV=development：返 Disallow: /', async () => {
      setEnv({ NODE_ENV: 'development' })

      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)

      assert.match(ctx.body, /User-agent: \*/)
      assert.match(ctx.body, /Disallow: \//)
      assert.doesNotMatch(ctx.body, /Sitemap:/)
      assert.match(ctx.body, /SuperUtils - development/)
    })

    it('4) NODE_ENV=test：返 Disallow: /', async () => {
      setEnv({ NODE_ENV: 'test' })

      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)

      assert.match(ctx.body, /Disallow: \//)
      assert.match(ctx.body, /SuperUtils - test/)
      assert.doesNotMatch(ctx.body, /Sitemap:/)
    })

    it('5) NODE_ENV 缺失时：回退为 development（Disallow）', async () => {
      delete process.env.NODE_ENV

      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)

      assert.match(ctx.body, /Disallow: \//)
      assert.match(ctx.body, /SuperUtils - development/)
    })
  })

  // ================================================================
  // 3. robots.txt - 响应头
  // ================================================================

  describe('robots() - 响应头', () => {
    it('6) Content-Type: text/plain; charset=utf-8', async () => {
      setEnv({ NODE_ENV: 'development' })
      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)
      assert.equal(ctx.type, 'text/plain; charset=utf-8')
    })

    it('7) Cache-Control: public, max-age=3600', async () => {
      setEnv({ NODE_ENV: 'production' })
      const ctx = createTrackingCtx()
      await controller.robots(ctx, {} as any)
      assert.equal(ctx._headers['Cache-Control'], 'public, max-age=3600')
    })

    it('8) 每次生成都包含当前时间戳', async () => {
      setEnv({ NODE_ENV: 'production' })
      const ctx = createTrackingCtx()
      const before = new Date().toISOString()
      await controller.robots(ctx, {} as any)
      const after = new Date().toISOString()

      const match = ctx.body.match(/# Generated: (.+)/)
      assert.ok(match, '应当包含 Generated 时间戳')
      const generated = match![1]
      assert.ok(generated >= before && generated <= after, `时间戳 ${generated} 应在 [${before}, ${after}] 区间内`)
    })
  })

  // ================================================================
  // 4. sitemap.xml - 安全开关
  // ================================================================

  describe('sitemap() - 安全开关', () => {
    it('9) RESUME_PUBLIC_V2_ENABLED 未设置 → 404', async () => {
      delete process.env.RESUME_PUBLIC_V2_ENABLED
      delete process.env.NODE_ENV

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.equal(ctx.status, 404)
      assert.match(ctx.body, /sitemap not enabled/)
    })

    it('10) RESUME_PUBLIC_V2_ENABLED=false → 404', async () => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'false' })

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.equal(ctx.status, 404)
      assert.match(ctx.body, /sitemap not enabled/)
    })

    it('11) RESUME_PUBLIC_V2_ENABLED=true → 走 repository', async () => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'true', PUBLIC_BASE_URL: 'https://test.com' })
      stubMethod(resumeRepository, 'findPublicList', async () => [])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.notEqual(ctx.status, 404, '启用时不应返回 404')
      assert.match(ctx.body, /<urlset/)
    })

    it('12) RESUME_PUBLIC_V2_ENABLED=1（非 "true" 字符串）→ 404', async () => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: '1' })

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.equal(ctx.status, 404, '只有严格 === "true" 才启用')
    })

    it('13) RESUME_PUBLIC_V2_ENABLED=TRUE（大写）→ 404', async () => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'TRUE' })

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.equal(ctx.status, 404, '大小写敏感，只接受小写 "true"')
    })
  })

  // ================================================================
  // 5. sitemap.xml - 静态路由
  // ================================================================

  describe('sitemap() - 静态路由', () => {
    beforeEach(() => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'true', PUBLIC_BASE_URL: 'https://test.com' })
      stubMethod(resumeRepository, 'findPublicList', async () => [])
    })

    it('14) 包含 3 个静态路由：/、/landing、/home/welcome', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.match(ctx.body, /<loc>https:\/\/test\.com\/<\/loc>/)
      assert.match(ctx.body, /<loc>https:\/\/test\.com\/landing<\/loc>/)
      assert.match(ctx.body, /<loc>https:\/\/test\.com\/home\/welcome<\/loc>/)
    })

    it('15) 首页 priority=1, changefreq=daily（JS 模板字符串把 1.0 序列化为 1）', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      // 提取 / 路由所在的 <url> 块
      // 注意：JS 模板字符串 `${1.0}` 会被 toString 成 "1" 而非 "1.0"
      // sitemap 解析器接受两者等价，故断言只匹配 "1"
      const homeBlock = ctx.body.match(/<url>\s*<loc>https:\/\/test\.com\/<\/loc>[\s\S]*?<\/url>/)
      assert.ok(homeBlock, '应包含 / 路由块')
      assert.match(homeBlock![0], /<priority>1<\/priority>/)
      assert.match(homeBlock![0], /<changefreq>daily<\/changefreq>/)
    })

    it('16) 静态页 priority=0.8, changefreq=weekly', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      const landingBlock = ctx.body.match(/<url>\s*<loc>https:\/\/test\.com\/landing<\/loc>[\s\S]*?<\/url>/)
      assert.ok(landingBlock)
      assert.match(landingBlock![0], /<priority>0\.8<\/priority>/)
      assert.match(landingBlock![0], /<changefreq>weekly<\/changefreq>/)
    })

    it('17) 静态路由 lastmod 是当天日期（YYYY-MM-DD）', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      const today = new Date().toISOString().split('T')[0]
      const homeBlock = ctx.body.match(/<url>\s*<loc>https:\/\/test\.com\/<\/loc>[\s\S]*?<\/url>/)
      assert.ok(homeBlock)
      assert.match(homeBlock![0], new RegExp(`<lastmod>${today}</lastmod>`))
    })
  })

  // ================================================================
  // 6. sitemap.xml - 动态路由（来自 repository）
  // ================================================================

  describe('sitemap() - 动态路由', () => {
    beforeEach(() => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'true', PUBLIC_BASE_URL: 'https://test.com' })
    })

    it('18) 启用时调用 resumeRepository.findPublicList(5000)', async () => {
      const captured: any = {}
      stubMethod(resumeRepository, 'findPublicList', async (limit: number) => {
        captured.limit = limit
        return []
      })

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.equal(captured.limit, 5000, '应传 limit=5000 防止 sitemap 超 50MB')
    })

    it('19) 动态 URL 来自 resume.id，路径前缀 /r/', async () => {
      stubMethod(resumeRepository, 'findPublicList', async () => [
        { id: 123, title: 'Resume A', img: null, updatedAt: '2026-06-23T10:00:00.000Z' }
      ])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.match(ctx.body, /<loc>https:\/\/test\.com\/r\/123<\/loc>/)
    })

    it('20) 动态路由 priority=0.6, changefreq=monthly', async () => {
      stubMethod(resumeRepository, 'findPublicList', async () => [
        { id: 1, title: null, img: null, updatedAt: '2026-06-23T10:00:00.000Z' }
      ])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      const dynamicBlock = ctx.body.match(/<url>\s*<loc>https:\/\/test\.com\/r\/1<\/loc>[\s\S]*?<\/url>/)
      assert.ok(dynamicBlock)
      assert.match(dynamicBlock![0], /<priority>0\.6<\/priority>/)
      assert.match(dynamicBlock![0], /<changefreq>monthly<\/changefreq>/)
    })

    it('21) 动态路由 lastmod 来自 resume.updatedAt（YYYY-MM-DD 格式）', async () => {
      stubMethod(resumeRepository, 'findPublicList', async () => [
        { id: 1, title: null, img: null, updatedAt: '2026-06-23T10:00:00.000Z' }
      ])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      const dynamicBlock = ctx.body.match(/<url>\s*<loc>https:\/\/test\.com\/r\/1<\/loc>[\s\S]*?<\/url>/)
      assert.ok(dynamicBlock)
      assert.match(dynamicBlock![0], /<lastmod>2026-06-23<\/lastmod>/)
    })

    it('22) 动态路由 updatedAt 缺失时：lastmod 回退为当天', async () => {
      stubMethod(resumeRepository, 'findPublicList', async () => [
        { id: 1, title: null, img: null, updatedAt: undefined }
      ])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      const today = new Date().toISOString().split('T')[0]
      const dynamicBlock = ctx.body.match(/<url>\s*<loc>https:\/\/test\.com\/r\/1<\/loc>[\s\S]*?<\/url>/)
      assert.ok(dynamicBlock)
      assert.match(dynamicBlock![0], new RegExp(`<lastmod>${today}</lastmod>`))
    })

    it('23) 多条动态 URL 都正确包含', async () => {
      stubMethod(resumeRepository, 'findPublicList', async () => [
        { id: 1, title: null, img: null, updatedAt: '2026-06-22T00:00:00.000Z' },
        { id: 2, title: null, img: null, updatedAt: '2026-06-23T00:00:00.000Z' },
        { id: 999, title: null, img: null, updatedAt: '2026-06-20T00:00:00.000Z' }
      ])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.match(ctx.body, /<loc>https:\/\/test\.com\/r\/1<\/loc>/)
      assert.match(ctx.body, /<loc>https:\/\/test\.com\/r\/2<\/loc>/)
      assert.match(ctx.body, /<loc>https:\/\/test\.com\/r\/999<\/loc>/)
    })

    it('24) 动态 URL 为空时：只含 3 个静态路由', async () => {
      stubMethod(resumeRepository, 'findPublicList', async () => [])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      const urlCount = (ctx.body.match(/<url>/g) || []).length
      assert.equal(urlCount, 3, '应只有 3 个静态路由')
    })

    it('25) PUBLIC_BASE_URL 缺失时动态路由用默认域名', async () => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'true' })
      delete process.env.PUBLIC_BASE_URL
      stubMethod(resumeRepository, 'findPublicList', async () => [
        { id: 5, title: null, img: null, updatedAt: '2026-06-23T00:00:00.000Z' }
      ])

      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)

      assert.match(ctx.body, /<loc>https:\/\/your-domain\.com\/r\/5<\/loc>/)
    })
  })

  // ================================================================
  // 7. sitemap.xml - 响应头
  // ================================================================

  describe('sitemap() - 响应头', () => {
    beforeEach(() => {
      setEnv({ RESUME_PUBLIC_V2_ENABLED: 'true' })
      stubMethod(resumeRepository, 'findPublicList', async () => [])
    })

    it('26) Content-Type: application/xml; charset=utf-8', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)
      assert.equal(ctx.type, 'application/xml; charset=utf-8')
    })

    it('27) Cache-Control: public, max-age=1800（比 robots 短）', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)
      assert.equal(ctx._headers['Cache-Control'], 'public, max-age=1800')
    })

    it('28) XML 含 urlset 根元素和命名空间', async () => {
      const ctx = createTrackingCtx()
      await controller.sitemap(ctx, {} as any)
      assert.match(ctx.body, /<\?xml version="1\.0" encoding="UTF-8"\?>/)
      assert.match(ctx.body, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/)
    })
  })
})
