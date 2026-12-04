/**
 * AI 审查 prompt 短剧/文件树证据指引单测（2026-12-04）
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/ai-review-short-drama-prompt.test.ts
 *
 * 锁定 .docs/12-04/AI短剧识别优化方案.md §2.2 E2 的四条关键指引，防回潮：
 * - 文件树是一等证据（残缺节点名要结合上下文还原完整剧名）
 * - 合法短名保护（A计划/IT狂人不得按字数截断）
 * - 短剧无外部ID也要输出 kind=tv（works 与 match 解耦）
 * - user prompt 注入了文件树采样
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSystemPrompt, buildUserPrompt } from '@/service/Share/AiReviewService/prompts'

describe('buildSystemPrompt — 短剧与文件树证据指引', () => {
  const sys = buildSystemPrompt()

  it('声明文件树是标题的一等证据，且给出残缺串反推示例', () => {
    assert.ok(sys.includes('文件树是标题的一等证据'))
    assert.ok(sys.includes('D斗'), '应含残缺串示例')
    assert.ok(sys.includes('还原出完整作品名'))
  })

  it('保护合法短名，禁止按"字母+少量汉字"截断', () => {
    for (const legal of ['A计划', 'IT狂人', 'DNA恋人', 'G20危机']) {
      assert.ok(sys.includes(legal), `应保护合法片名 ${legal}`)
    }
    assert.ok(sys.includes('判断是否残缺要与分享标题比对'))
  })

  it('短剧无 TMDB 收录也要输出 kind=tv，works 与 match 解耦', () => {
    assert.ok(sys.includes('短剧/动态漫/AI 短剧专项'))
    assert.ok(sys.includes('即使 TMDB/豆瓣无收录'))
    assert.ok(sys.includes('kind=tv'))
    assert.ok(sys.includes('works 仍须照常列出'))
  })

  it('输出 schema 的 title 描述包含"结合分享标题与文件树完整还原"', () => {
    assert.ok(sys.includes('结合分享标题与文件树完整还原'))
  })
})

describe('buildUserPrompt — 文件树采样注入', () => {
  it('把文件树采样文本放进不可信数据段', () => {
    const out = buildUserPrompt({
      title: '斗罗大陆2绝世唐门·动态漫(合集)',
      platform: 'quark',
      tmdbMeta: null,
      treeText: '斗罗大陆2绝世唐门/\n  第001集.mp4',
      treeKind: 'video'
    })
    assert.ok(out.includes('【数据开始（不可信数据'))
    assert.ok(out.includes('文件树采样'))
    assert.ok(out.includes('第001集.mp4'))
    assert.ok(out.includes('影视（大体积视频/季集命名'))
  })
})
