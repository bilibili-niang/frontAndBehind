/**
 * LLM works 作品单元归约单测（2026-12-07，方案 §P0-2）
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/ai-review-work-unit-normalize.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isCodeLikeWorkTitle, normalizeLlmWorks, pickShowNameFromPath } from '@/service/Share/AiReviewService/worksUnit'
import type { RawWork } from '@/service/Share/CodeReview/works'
import { workEvidencePaths } from '@/service/Share/shared/workEvidence'

const work = (title: string, evidence: string, overrides: Partial<RawWork> & { evidencePaths?: string[] } = {}): RawWork => ({
  title,
  kind: 'movie',
  confidence: 0.9,
  seasonNumber: null,
  seasons: null,
  episodes: null,
  evidence,
  sizeHint: null,
  ...overrides
})

describe('isCodeLikeWorkTitle', () => {
  it('识别纯序号、技术词与纯集号', () => {
    for (const t of ['01- 高码率', '07- 高码率', 'S01E03', '第03集', '4K HDR']) {
      assert.equal(isCodeLikeWorkTitle(t), true, `应判无信号：${t}`)
    }
  })

  it('保留有实义的片名与部号', () => {
    for (const t of ['第6部：万罚朝中', '一眉道人', '大明锦衣卫 0001：检查百户贺六']) {
      assert.equal(isCodeLikeWorkTitle(t), false, `应保留：${t}`)
    }
  })
})

describe('pickShowNameFromPath', () => {
  it('跳过 Season/S01/4K 无信息季目录，上溯到真实剧名', () => {
    assert.equal(pickShowNameFromPath('火凤辽源 第二季/Season 2', '国漫（2025）'), '火凤辽源')
    assert.equal(pickShowNameFromPath('某剧/某剧/S01/4K', '某剧 第1季'), '某剧')
  })

  it('剥掉年份/季词，保留开头字母（不误伤 A计划 类合法片名）', () => {
    assert.equal(pickShowNameFromPath('Z择日飞升（2026）', '择日飞升'), 'Z择日飞升')
    assert.equal(pickShowNameFromPath('一斩苍穹（2026）/Season 1', '一斩苍穹'), '一斩苍穹')
  })

  it('父路径与标题均无信号时返回空串（交给调用方拒绝）', () => {
    assert.equal(pickShowNameFromPath('S1/4K', '10- 高码率'), '')
    assert.equal(pickShowNameFromPath('', '2025 10 03-第6期'), '')
  })
})

describe('normalizeLlmWorks', () => {
  it('生产样本：20 个分集噪声文件收敛为一部剧（episodes=文件数）', () => {
    const items = Array.from({ length: 20 }, (_, i) =>
      work(`${String(i + 1).padStart(2, '0')}- 高码率`, `百花杀/${String(i + 1).padStart(2, '0')}-4K.高码率.mp4`, { episodes: 1 })
    )
    const r = normalizeLlmWorks({ works: items, shareTitle: '百花杀2026' })
    assert.equal(r.works.length, 1)
    assert.equal(r.works[0].title, '百花杀')
    assert.equal(r.works[0].kind, 'tv')
    assert.equal(r.works[0].episodes, 20)
    assert.equal(r.mergedWorks.length, 19)
    assert.equal(r.rejectedWorks.length, 0)
  })

  it('SxxExx 连续集号按父目录收敛', () => {
    const r = normalizeLlmWorks({
      works: [1, 2, 3].map((n) => work(`S01E0${n}`, `某剧/S01E0${n}.mp4`, { episodes: 1 })),
      shareTitle: '某剧 第一季'
    })
    assert.equal(r.works.length, 1)
    assert.equal(r.works[0].title, '某剧')
    assert.equal(r.works[0].episodes, 3)
  })

  it('不同片名合集逐部保留，不误并', () => {
    const r = normalizeLlmWorks({
      works: [
        work('一眉道人', '合集/一眉道人1989.mp4'),
        work('精灵变', '合集/精灵变.Banana.Spirit.1992.mkv')
      ],
      shareTitle: '林正英电影大全'
    })
    assert.equal(r.works.length, 2)
    assert.deepEqual(r.works.map((w) => w.title), ['一眉道人', '精灵变'])
  })

  it('音频章节改走 music，不进 TMDB 影视路由', () => {
    const r = normalizeLlmWorks({
      works: [work('大明锦衣卫 0001：检查百户贺六', '大明锦衣卫/0001.wma')],
      shareTitle: '大明锦衣卫 001-180'
    })
    assert.equal(r.works.length, 1)
    assert.equal(r.works[0].kind, 'music')
    assert.ok(r.mergedWorks[0].rejectReasons[0].includes('音频章节'))
  })

  it('低置信单元进审计不建边；同名同季重复项合并', () => {
    const r = normalizeLlmWorks({
      works: [
        work('低信号', '某/低信号.mp4', { confidence: 0.6 }),
        work('鬼灭之刃', '某/鬼灭之刃A.mp4', { kind: 'tv', seasonNumber: 2, episodes: 12 }),
        work('鬼灭之刃', '某/鬼灭之刃B.mp4', { kind: 'tv', seasonNumber: 2, episodes: 12 })
      ],
      shareTitle: '鬼灭之刃'
    })
    assert.equal(r.works.length, 1)
    assert.equal(r.works[0].episodes, 12)
    assert.equal(r.rejectedWorks.length, 1)
    assert.ok(r.rejectedWorks[0].rejectReasons[0].includes('confidence'))
    assert.equal(r.mergedWorks.length, 1)
  })
})

describe('workEvidencePaths', () => {
  it('优先多路路径，兼容旧 evidence 单条', () => {
    assert.deepEqual(workEvidencePaths({ evidence: '旧路径', evidencePaths: ['A', 'B'] }), ['A', 'B'])
    assert.deepEqual(workEvidencePaths({ evidence: '旧路径' }), ['旧路径'])
    assert.deepEqual(workEvidencePaths({ evidence: null, evidencePaths: ['', 'A', 'A'] }), ['A'])
  })

  it('同名单元归并时保留两侧证据路径', () => {
    const r = normalizeLlmWorks({
      works: [
        work('某剧', '某剧/A.mp4', { kind: 'tv', seasonNumber: 1, evidencePaths: ['某剧/A.mp4', '某剧/B.mp4'] }),
        work('某剧', '某剧/C.mp4', { kind: 'tv', seasonNumber: 1, evidencePaths: ['某剧/C.mp4'] })
      ],
      shareTitle: '某剧'
    })
    assert.equal(r.works.length, 1)
    assert.deepEqual(r.works[0].evidencePaths, ['某剧/A.mp4', '某剧/B.mp4', '某剧/C.mp4'])
  })
})
