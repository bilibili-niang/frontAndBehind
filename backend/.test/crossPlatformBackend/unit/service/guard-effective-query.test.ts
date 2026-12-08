/**
 * 守卫层有效性闸门单测（2026-12-08 盲区试刮 19 条错配教训）
 *
 * 覆盖：
 *   ① hasEffectiveSearchSignal：A 类垃圾变体清洗后（空串/泛词/季集残渣/强非影视）全部拒绝
 *   ② hasEffectiveSearchSignal：正常短标题、12-07 高价值样本、B 类有效词全部放行（零误伤）
 *   ③ guardFirstHitByTitle：用 12-08 只读诊断抓到的真实 TMDB 首位对象回放，A 类 6 种形态全拒
 *   ④ guardFirstHitByTitle：正常标题与 B 类有效词仍放行（闸门不改变既有相似度语义）
 *
 * 手法：纯函数级测试，零网络/DB。候选对象字段取自 meta-search 只读诊断的真实返回。
 * 运行：cd backend && npx tsx --tsconfig apps/crossPlatformBackend/tsconfig.json --test .test/crossPlatformBackend/unit/service/guard-effective-query.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  hasEffectiveSearchSignal,
  guardFirstHitByTitle,
  pickBestSearchHit,
  type TmdbSearchItem
} from '@/service/Share/TmdbMetaService'
import { cleanName } from '@/service/PanCrawl/search/titleMatcher'

// ---------- ① 无效查询词（清洗后形态，取自 guard-leak-diagnose.ts 实测） ----------
const INVALID_CLEANED: Array<[string, string]> = [
  ['圣诞特别篇', '特别篇'],
  ['韩剧', '韩剧'],
  ['圣诞特辑', ''],
  ['中文版', ''],
  ['【PC', 'pc'],
  ['1-3季全', '全'],
  ['清华大学公开课', '清华大学公开课'],
  ['季全集', '季'],
  ['01-S09季全集 英剧', '01 英剧']
]

for (const [variant, cleaned] of INVALID_CLEANED) {
  test(`有效性闸门拒绝垃圾变体 "${variant}"（清洗后="${cleaned}"）`, () => {
    assert.equal(cleanName(variant), cleaned, `cleanName("${variant}") 清洗形态应与诊断一致`)
    assert.equal(hasEffectiveSearchSignal(cleaned), false)
  })
}

// ---------- ② 正常查询词零误伤 ----------
const VALID_CLEANED = [
  '黑镜', '黄海', '手机', '佛爷', '破晓东方', '生活不是韩剧',
  '侠盗猎车手', '星露谷物语', '呼叫助产士', '绝命毒师', 'breaking bad'
]

for (const q of VALID_CLEANED) {
  test(`有效性闸门放行有效查询词 "${q}"`, () => {
    assert.equal(hasEffectiveSearchSignal(q), true)
  })
}

test('有效性闸门：强非影视描述无论搭配什么都不放行', () => {
  for (const q of ['清华大学公开课', '资料大全', 'windows 激活版', '本地部署教程']) {
    assert.equal(hasEffectiveSearchSignal(q), false, q)
  }
})

test('有效性闸门：纯符号/空串拒绝', () => {
  for (const q of ['', '   ', '（）']) assert.equal(hasEffectiveSearchSignal(q), false)
})

// ---------- ③ 守卫回放：A 类错配全部被拒 ----------
const A_CASES: Array<[string, TmdbSearchItem]> = [
  ['圣诞特别篇', { id: 1, title: '呼叫助产士：2023圣诞特别篇' }],
  ['韩剧', { id: 2, title: '生活不是韩剧' }],
  ['圣诞特辑', { id: 3, name: '史努比特辑：圣诞大作战' }],
  ['中文版', { id: 4, title: '梅西去乐趣岛 中文版' }],
  ['【PC', { id: 5, name: 'Pitong Pasiklab Sa PC' }],
  ['清华大学公开课', { id: 6, name: '清华大学公开课中国建筑史' }]
]

for (const [variant, hit] of A_CASES) {
  test(`守卫拒绝 A 类错配 "${variant}" → ${hit.title || hit.name}`, () => {
    assert.equal(guardFirstHitByTitle(variant, hit), null)
  })
}

test('守卫：movie/tv 双首位都被闸门拒绝时选优返回 null', () => {
  const best = pickBestSearchHit(
    '韩剧',
    guardFirstHitByTitle('韩剧', { id: 2, title: '生活不是韩剧' }),
    guardFirstHitByTitle('韩剧', { id: 7, name: '想谈一场韩剧般的恋爱' })
  )
  assert.equal(best, null)
})

// ---------- ④ 零误伤：正常标题 / B 类有效词仍放行 ----------
const PASS_CASES: Array<[string, TmdbSearchItem]> = [
  ['黑镜', { id: 10, name: '黑镜' }],
  ['黄海', { id: 11, title: '黄海', original_title: '黄海' }],
  ['手机', { id: 12, title: '手机' }],
  ['破晓东方', { id: 13, name: '破晓东方' }],
  ['生活不是韩剧', { id: 14, title: '生活不是韩剧' }],
  // B 类边界：有效词但内容非影视，本方案明确不处理，闸门不得误伤
  ['侠盗猎车手', { id: 20, title: '侠盗猎车手VI：分量十足的一瞥' }]
]

for (const [variant, hit] of PASS_CASES) {
  test(`守卫放行正常标题 "${variant}" → ${hit.title || hit.name}`, () => {
    assert.equal(guardFirstHitByTitle(variant, hit), hit)
  })
}

test('守卫：无候选仍返回 null（既有行为不变）', () => {
  assert.equal(guardFirstHitByTitle('韩剧', null), null)
})
