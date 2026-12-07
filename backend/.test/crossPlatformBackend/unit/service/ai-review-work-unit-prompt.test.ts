/**
 * AI 审查 works 作品单元规则单测（2026-12-07）
 * 锁定 .docs/12-07/合集拆分与LLM作品单元识别改造方案.md §P0-1：
 * - 一项 works = 一个作品，不是文件夹/文件
 * - 连续编号分集收敛为一项剧集（episodes=文件数）
 * - 分卷/多版本/多语言轨合并；不同片名合集逐部保留
 * - 音频章节/软件不得输出 movie/tv；低置信不输出；evidence.paths 列全
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/ai-review-work-unit-prompt.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildSystemPrompt, buildUserPrompt, parseReviewOutput } from '@/service/Share/AiReviewService/prompts'

describe('buildSystemPrompt — 作品单元定义', () => {
  const sys = buildSystemPrompt()

  it('明确一项 works 是作品而非文件夹/文件', () => {
    assert.ok(sys.includes('一项 works = 一个可独立搜索的作品'))
    assert.ok(sys.includes('不是一个文件夹/文件'))
  })

  it('连续编号分集收敛为单一剧集单元', () => {
    assert.ok(sys.includes('连续编号视频'))
    assert.ok(sys.includes('episodes=文件数'))
    assert.ok(sys.includes('禁止按文件逐项输出'))
  })

  it('季/分卷/多版本合并，异名合集逐部保留', () => {
    assert.ok(sys.includes('seasonNumber 不同的多项'))
    assert.ok(sys.includes('分卷（cd1/cd2'))
    assert.ok(sys.includes('不同片名'))
    assert.ok(sys.includes('保留真实合集拆分'))
  })

  it('非影视章节与低置信单元有硬约束', () => {
    assert.ok(sys.includes('.wma/.mp3 连续章节'))
    assert.ok(sys.includes('禁止输出 movie/tv'))
    assert.ok(sys.includes('confidence < 0.7 的单元不要列'))
    assert.ok(sys.includes('全部') && sys.includes('最多 20 条'))
  })
})

describe('buildUserPrompt — 结构证据用于作品粒度', () => {
  it('声明频次/集数/形态统计是作品名与单元粒度的一等证据', () => {
    const out = buildUserPrompt({
      title: '百花杀2026',
      platform: 'quark',
      tmdbMeta: null,
      treeText: '百花杀/\n  01-4K.高码率.mp4',
      treeEvidenceText: '集数统计：连续编号视频 20 个',
      treeKind: 'video'
    })
    assert.ok(out.includes('作品名与单元粒度判定的一等证据'))
    assert.ok(out.includes('集数统计：连续编号视频 20 个'))
  })
})

describe('parseReviewOutput — episodes 与 evidence 契约', () => {
  const raw = JSON.stringify({
    match: 'not_applicable',
    legal: 'legal',
    works: [
      {
        title: '百花杀',
        kind: 'tv',
        seasonNumber: 0,
        episodes: 20,
        confidence: 0.93,
        evidence: { paths: ['百花杀/01-4K.高码率.mp4', '百花杀/02-4K.高码率.mp4'] }
      }
    ]
  })

  it('保留 LLM 输出的集数，证据首条路径兼容旧契约', () => {
    const parsed = parseReviewOutput(raw)
    assert.equal(parsed.works[0].episodes, 20)
    assert.equal(parsed.works[0].evidence, '百花杀/01-4K.高码率.mp4')
    assert.deepEqual(parsed.works[0].evidencePaths, [
      '百花杀/01-4K.高码率.mp4',
      '百花杀/02-4K.高码率.mp4'
    ])
  })
})
