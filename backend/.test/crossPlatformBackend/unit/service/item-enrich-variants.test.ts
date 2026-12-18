/**
 * 搜索变体队列单测（2026-12-07 下一轮：CJK 主体段兜底）
 * 纯函数，零外呼。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { cjkPrimarySegment, deriveTitleVariants } from '@/service/Share/ItemService/ItemEnrichJob'

test('cjkPrimarySegment：取最长纯中文段，排除假名/谚文/西里尔/拉丁', () => {
  assert.equal(cjkPrimarySegment('普通人 Ordinary Person Viu'), '普通人')
  assert.equal(cjkPrimarySegment('鸟女 Sisters in Arms'), '鸟女')
  assert.equal(cjkPrimarySegment('七人的复活 7인의 부활'), '七人的复活')
  // 日文汉字「東京」是 CJK 统一表意文字，假名「リベンジ」被切掉，剩 2 字段仍可入段
  assert.equal(cjkPrimarySegment('东京复仇者2 血色万圣节篇 東京リベンジ'), '血色万圣节篇')
  assert.equal(cjkPrimarySegment('Shou Hu Jie Fang Xi'), '') // 纯拼音无 CJK，放弃
  assert.equal(cjkPrimarySegment('Чингисийн Хүүхдүүд'), '')
  assert.equal(cjkPrimarySegment(''), '')
})

test('deriveTitleVariants：混排标题末尾追加 CJK 主体段变体', () => {
  const v = deriveTitleVariants('普通人 Ordinary Person 2017 Viu -ZmWeb')
  assert.equal(v[0], '普通人 Ordinary Person Viu') // 强清洗首选
  assert.ok(v.includes('普通人'), '应含 CJK 兜底变体')
  assert.equal(v[v.length - 1], '普通人') // CJK 段放最后
})

test('deriveTitleVariants：整串已纯中文时不重复加 CJK 变体', () => {
  const v = deriveTitleVariants('钢琴家 HDR')
  assert.deepEqual(v, ['钢琴家', '钢琴家 HDR'])
})

test('deriveTitleVariants：无 CJK 段的纯外文/拼音标题不追加变体', () => {
  const v = deriveTitleVariants('Shou Hu Jie Fang Xi 2019 S01Ep09 -CMCTV')
  assert.ok(!v.some(x => /^[\u4e00-\u9fff]{2,}$/.test(x)), '不应产生 CJK 变体')
})

test('deriveTitleVariants：变体去重（stripped 与 cjk 段相同时只留一个）', () => {
  const v = deriveTitleVariants('大王饶命3 第3季')
  assert.equal(new Set(v).size, v.length)
})

test('deriveTitleVariants：单字母防爬前缀标题追加剥前缀变体', () => {
  const v = deriveTitleVariants('M冒牌暴徒2026')
  assert.ok(v.includes('M冒牌暴徒'))
  assert.ok(v.includes('冒牌暴徒'))
})
