/**
 * 占位 meta 豁免 + 日期标题不作作品名（2026-12-09 日期占位合集卡 bug）
 * 覆盖：
 *  - isDateLikeTitle：纯日期/纯数字判定，合法片名（2020东京奥运/A计划）不误伤
 *  - pickTitleCandidateWithRef：日期型 ref/候选不参与打分，真实剧名胜出
 *  - CodeReview.checkMatch：占位 meta → not_applicable，不误判 mismatch
 *  - 占位 meta 判定（tmdbId<=0 / notFound=true）
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx --test <本文件>
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isDateLikeTitle, pickTitleCandidateWithRef, extractWorks } from '@/service/Share/CodeReview/works'
import { codeReviewService } from '@/service/Share/CodeReview'
import { buildSystemPrompt, buildUserPrompt } from '@/service/Share/AiReviewService/prompts'

const DATE_TITLE = '2026年11月20日'
const REAL_SHOW = '初雪落临川第一季（181集）'

describe('isDateLikeTitle — 日期型标题判定', () => {
  it('识别中文日期 / 横杠日期 / 纯数字日期', () => {
    for (const s of ['2026年11月20日', '2026年1月2日', '2026-11-20', '2026.11.20', '20261120', '202611']) {
      assert.equal(isDateLikeTitle(s), true, `${s} 应为日期型`)
    }
  })
  it('合法片名不误伤', () => {
    for (const s of ['初雪落临川第一季', 'A计划', '2020东京奥运', '斗破苍穹2023', '庆余年 第4季', '2026短剧合集']) {
      assert.equal(isDateLikeTitle(s), false, `${s} 不应判为日期型`)
    }
  })
})

describe('pickTitleCandidateWithRef — 日期型 shareTitle 不再压过真实剧名', () => {
  it('日期 ref 时，真实剧名候选胜出（回归 bug 核心）', () => {
    const picked = pickTitleCandidateWithRef([REAL_SHOW, DATE_TITLE], DATE_TITLE)
    assert.ok(picked.includes('初雪落临川') && !isDateLikeTitle(picked), `应选出真实剧名（stripNoise 剥集数是正确行为），实得 ${picked}`)
  })
  it('日期候选被排除，即使信息量高', () => {
    const picked = pickTitleCandidateWithRef([DATE_TITLE, '初雪落临川 第一季'], '')
    assert.equal(picked, '初雪落临川 第一季')
  })
  it('正常参照仍生效：D斗🍍 残缺串 vs 完整剧名（E3 不回退）', () => {
    const picked = pickTitleCandidateWithRef(['D斗🍍', '斗罗大陆2绝世唐门'], '斗罗大陆2绝世唐门·动态漫')
    assert.ok(picked.includes('斗罗'), `应选出完整剧名，实得 ${picked}`)
  })
  it('合法短名 A计划 保留', () => {
    assert.equal(pickTitleCandidateWithRef(['A计划'], 'A计划'), 'A计划')
  })
})

describe('CodeReview.checkMatch — 占位 meta 豁免', () => {
  const tree: any = {
    name: '1', type: 'dir', children: [
      { name: REAL_SHOW, type: 'dir', children: [
        { name: '第1集.mp4', type: 'file', size: 1 }, { name: '第2集.mp4', type: 'file', size: 1 }
      ] }
    ]
  }
  it('占位 meta（tmdbId=0/notFound）→ match=not_applicable，不判 mismatch', () => {
    const r = codeReviewService.review({
      title: DATE_TITLE, platform: '', tree,
      tmdbMeta: { title: DATE_TITLE, originalTitle: null, mediaType: 'movie', year: null, tmdbId: 0, notFound: true }
    })!
    assert.equal(r.match, 'not_applicable', '占位 meta 必须豁免 match')
    assert.equal(r.suggestedTitle, null)
    assert.ok(r.rules.includes('match:placeholder-meta'))
  })
  it('有效 meta（正 tmdbId）仍正常比对，不误豁免', () => {
    const r = codeReviewService.review({
      title: '初雪落临川', platform: '', tree,
      tmdbMeta: { title: '初雪落临川', originalTitle: null, mediaType: 'tv', year: null, tmdbId: 12345, notFound: false }
    })!
    assert.notEqual(r.match, 'not_applicable', '有效 meta 不应豁免')
  })
  it('无 meta → not_applicable（原语义保持）', () => {
    const r = codeReviewService.review({ title: DATE_TITLE, platform: '', tree, tmdbMeta: null })!
    assert.equal(r.match, 'not_applicable')
  })
})

describe('extractWorks — 日期标题下从文件树提真实剧名', () => {
  const tree: any = { name: '1', type: 'dir', children: [
    { name: '1', type: 'dir', children: [
      { name: REAL_SHOW, type: 'dir', children: [
        { name: '第1集.mp4', type: 'file', size: 1 }, { name: '第2集.mp4', type: 'file', size: 1 }, { name: '第3集.mp4', type: 'file', size: 1 }
      ] }
    ] }
  ] }
  it('shareTitle 为日期时，works 标题不含日期', () => {
    const works = extractWorks(tree, DATE_TITLE)
    assert.ok(works.length > 0)
    for (const w of works) {
      assert.ok(!isDateLikeTitle(w.title), `works 标题不应是日期：${w.title}`)
      assert.ok(w.title.includes('初雪落临川'), `应提到真实剧名：${w.title}`)
    }
  })
})

describe('LLM prompt — 占位豁免与日期标题指引', () => {
  it('system prompt 含占位豁免与日期标题禁止规则', () => {
    const sys = buildSystemPrompt()
    assert.ok(sys.includes('占位') && sys.includes('not_applicable'), '审查 2 应有占位豁免说明')
    assert.ok(sys.includes('纯日期'), '审查 4 应有日期标题禁止规则')
  })
  it('user prompt 对占位 meta 标注 PLACEHOLDER', () => {
    const p = buildUserPrompt({
      title: DATE_TITLE, platform: '', treeText: '',
      tmdbMeta: { title: DATE_TITLE, originalTitle: null, mediaType: 'movie', year: null, tmdbId: 0, notFound: true }
    })
    assert.ok(p.includes('占位') && p.includes('not_applicable'), '占位 meta 应在数据段标注')
  })
  it('有效 meta 不标注占位', () => {
    const p = buildUserPrompt({
      title: '初雪落临川', platform: '', treeText: '',
      tmdbMeta: { title: '初雪落临川', originalTitle: null, mediaType: 'tv', year: null, tmdbId: 12345, notFound: false }
    })
    assert.ok(!p.includes(' placeholder') && !p.includes('【占位'), '有效 meta 不应标注占位')
  })
})
