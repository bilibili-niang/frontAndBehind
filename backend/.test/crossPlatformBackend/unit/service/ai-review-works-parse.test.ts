import assert from 'node:assert/strict'
import test from 'node:test'
import { parseReviewOutput } from '@/service/Share/AiReviewService/prompts'

/** 构造一份最小合法审查 JSON（0922 T6.2：LLM 引擎恢复 works 产出后的解析契约；0929 分类退役不再含 category） */
const baseReview = (works: unknown) =>
  JSON.stringify({
    kind: 'movie',
    match: 'match',
    matchConfidence: 0.8,
    matchEvidence: [],
    suggestedTitle: null,
    legal: 'legal',
    legalConfidence: 0.9,
    legalCategory: null,
    legalEvidence: [],
    works
  })

test('parseReviewOutput：无 category 字段照常解析（分类体系退役，2026-09-29）', () => {
  const json = parseReviewOutput(baseReview([]))
  assert.equal(json.kind, 'movie')
  assert.equal(json.category, undefined)
})

test('parseReviewOutput：works 合法项透传（title/kind/seasonNumber/confidence/evidence）', () => {
  const json = parseReviewOutput(
    baseReview([
      { title: '第6部：万罚朝中.2009.mp4', kind: 'movie', seasonNumber: 0, confidence: 0.95, evidence: { paths: ['电锯惊魂 1-10部/第6部.mp4'] } },
      { title: '实习医生格蕾 第 3 季', kind: 'tv', seasonNumber: 3, confidence: 0.9, evidence: { paths: ['S03'] } }
    ])
  )
  assert.equal(json.works.length, 2)
  assert.equal(json.works[0].title, '第6部：万罚朝中.2009.mp4')
  assert.equal(json.works[0].kind, 'movie')
  assert.equal(json.works[0].confidence, 0.95)
  // 0929+ 实现：evidence 收敛为单条路径字符串（对象形态入库会变 [object Object]），取 paths 首条
  assert.equal(json.works[0].evidence, '电锯惊魂 1-10部/第6部.mp4')
  assert.equal(json.works[1].seasonNumber, 3)
})

test('parseReviewOutput：works 脏数据容错（无 title 剔除、seasonNumber<1 归零、confidence 越界归 0.5）', () => {
  const json = parseReviewOutput(
    baseReview([
      { kind: 'movie' },                                   // 无 title → 剔除
      { title: '   ' },                                    // 空 title → 剔除
      { title: '某某', kind: 'movie', seasonNumber: -2, confidence: 5 },  // season 归零、conf 归 0.5
      { title: '剧集', kind: 'tv', seasonNumber: 2.7 },     // season 取整
      'not-an-object'                                      // 非对象 → 剔除
    ])
  )
  assert.equal(json.works.length, 2)
  assert.equal(json.works[0].seasonNumber, 0)
  assert.equal(json.works[0].confidence, 0.5)
  assert.equal(json.works[1].seasonNumber, 2)
})

test('parseReviewOutput：works 缺失/非数组 → 空数组（不抛，LLM 偶发缺字段）', () => {
  assert.deepEqual(parseReviewOutput(baseReview(undefined)).works, [])
  assert.deepEqual(parseReviewOutput(baseReview('oops')).works, [])
  assert.deepEqual(parseReviewOutput(baseReview(null)).works, [])
})

test('parseReviewOutput：带 ```json 围栏的 works 输出照样解析', () => {
  const fenced = '```json\n' + baseReview([{ title: '第1部.mp4', kind: 'movie', seasonNumber: 0, confidence: 0.9 }]) + '\n```'
  const json = parseReviewOutput(fenced)
  assert.equal(json.works.length, 1)
  assert.equal(json.works[0].title, '第1部.mp4')
})
