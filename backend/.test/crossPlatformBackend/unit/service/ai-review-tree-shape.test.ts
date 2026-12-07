/**
 * 文件树结构信号单测（2026-12-07 P2）
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/ai-review-tree-shape.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { FileTreeNode } from '@/schema/share/Share'
import { detectTreeShapeSignals, formatTreeShapeSignals } from '@/service/Share/AiReviewService/treeShape'
import { buildTreeEvidenceText } from '@/service/Share/AiReviewService/treeEvidence'
import { normalizeLlmWorks } from '@/service/Share/AiReviewService/worksUnit'

const file = (name: string): FileTreeNode => ({ name, type: 'file', size: 50 * 1024 * 1024 })
const dir = (name: string, children: FileTreeNode[]): FileTreeNode => ({ name, type: 'dir', children })

const audioBook = dir('大明锦衣卫 001-180', Array.from({ length: 8 }, (_, i) =>
  file(`大明锦衣卫 ${String(i + 1).padStart(4, '0')}：第${i + 1}章.wma`)
))
const collection = dir('电影合集', ['一眉道人1989', '鬼打鬼1992', '僵尸先生1985', '精灵变1992', '非洲和尚1991', '密宗威龙1991']
  .map((n) => file(`${n}.mkv`)))
const episodes = dir('百花杀', Array.from({ length: 20 }, (_, i) => file(`${String(i + 1).padStart(2, '0')}-4K.高码率.mp4`)))

describe('detectTreeShapeSignals', () => {
  it('有声书章节树判 nonFilm，不判合集', () => {
    const s = detectTreeShapeSignals(audioBook)
    assert.equal(s.nonFilm, true)
    assert.equal(s.audioRatio, 1)
    assert.ok(s.audioChapters >= 5)
    assert.equal(s.collection, false)
  })

  it('多片名合集判 collection，不判 nonFilm', () => {
    const s = detectTreeShapeSignals(collection)
    assert.equal(s.collection, true)
    assert.equal(s.nonFilm, false)
    assert.ok(s.distinctVideoNames >= 5)
  })

  it('连续编号分集不因集数多被误判为合集', () => {
    const s = detectTreeShapeSignals(episodes)
    assert.equal(s.collection, false)
    assert.equal(s.episodeFiles, 20)
  })

  it('无树返回安全的默认值', () => {
    const s = detectTreeShapeSignals(null)
    assert.equal(s.nonFilm, false)
    assert.equal(s.collection, false)
  })
})

describe('结构信号接入', () => {
  it('注入 LLM 输入摘要', () => {
    const text = buildTreeEvidenceText(audioBook, '大明锦衣卫 001-180')
    assert.ok(text.includes('结构信号'))
    assert.ok(text.includes('非影视(有声书/章节音频)=是'))
  })

  it('nonFilm 信号把影视 work 强制改走 music 路由', () => {
    const r = normalizeLlmWorks({
      works: [{
        title: '大明锦衣卫', kind: 'movie', confidence: 0.9,
        seasonNumber: null, seasons: null, episodes: null,
        evidence: '大明锦衣卫/0001.wma', sizeHint: null
      }],
      shareTitle: '大明锦衣卫 001-180',
      shape: detectTreeShapeSignals(audioBook)
    })
    assert.equal(r.works.length, 1)
    assert.equal(r.works[0].kind, 'music')
    assert.ok(r.mergedWorks[0].rejectReasons[0].includes('有声书'))
  })

  it('结构信号摘要可直接阅读', () => {
    assert.ok(formatTreeShapeSignals(detectTreeShapeSignals(collection)).includes('多片名合集=是'))
  })
})
