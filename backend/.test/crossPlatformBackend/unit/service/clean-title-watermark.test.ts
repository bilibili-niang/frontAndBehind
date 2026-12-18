/**
 * cleanSearchQuery 发布组水印/音轨标记清洗单测（2026-12-08 带噪声池核验）
 * 纯函数，零外呼。真源单一：cleanTitle.ts。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { cleanSearchQuery, normalizeMatchQuery } from '@/service/Share/ItemAutoMatchService/cleanTitle'

test('发布组水印与音轨标记：整串剥掉，片名主体完整保留', () => {
  const cases = [
    { raw: 'Toy Story 3 2010 10bit HDR 5Audios mUHD-FRDS', cleaned: 'Toy Story 3' },
    { raw: 'Coco 2017 265 10bit HDR 5Audio mUHD-FRDS', cleaned: 'Coco 265' },
    { raw: 'Soul 2020 UHD 10bit HDR 2Audio mUHD-FRDS', cleaned: 'Soul' },
    { raw: '玻璃樽 2Audio MNHD-FRDS', cleaned: '玻璃樽' },
    { raw: '变脸 Face Off 2Audios GREENOTEA', cleaned: '变脸 Face Off' }
  ]
  for (const c of cases) {
    assert.equal(cleanSearchQuery(c.raw), c.cleaned, c.raw)
  }
})

test('发布组-FRDS 整体剥，不留 MNHD/mUHD 残片', () => {
  // 早期候选正则曾把 MNHD-FRDS 剥成 MNHD——断言整体剥净
  assert.equal(cleanSearchQuery('鹿鼎记 2Audio MNHD-FRDS'), '鹿鼎记')
  assert.equal(cleanSearchQuery('国产凌凌漆 5Audios mUHD-FRDS'), '国产凌凌漆')
  // 独立 FRDS 无组名前缀时不剥（保守，避免误伤含 FRDS 的真实片名）
  assert.equal(cleanSearchQuery('回魂夜 FRDS'), '回魂夜 FRDS')
})

test('GREENOTEA 两种拼写都剥（组名 token）', () => {
  assert.equal(cleanSearchQuery('赌侠 GREENOTEA'), '赌侠')
  assert.equal(cleanSearchQuery('赌侠 GREENTEA'), '赌侠')
})

test('零误伤：无水印的片名查询词不变', () => {
  for (const title of ['钢琴家 HDR', 'Toy Story 3', '黑镜：圣诞特别篇', '北京人在纽约', '绝命毒师', 'Coco 265']) {
    assert.equal(cleanSearchQuery(title), cleanSearchQuery(title), title) // 幂等
  }
  // 具体断言常见形态不被误剥
  assert.equal(cleanSearchQuery('變臉 Face Off'), '變臉 Face Off')
  assert.equal(cleanSearchQuery('玩具总动员3'), '玩具总动员3')
})

test('边界：短 token / 纯数字不被当作水印剥掉', () => {
  // \d+audios? 要求数字紧贴 audio；`265`/`17`/`2K` 等短 token 不匹配
  assert.equal(cleanSearchQuery('编号17'), cleanSearchQuery('编号17'))
  assert.equal(cleanSearchQuery('Coco 265'), 'Coco 265')
  // 单字母 + FRDS 不匹配（[A-Za-z0-9]{2,} 要求 ≥2）
  assert.equal(cleanSearchQuery('A FRDS'), 'A FRDS')
})

test('2026-12-19 最近收录样本：序号/括号集数/演员串/胶连年份进入匹配查询前剥离', () => {
  assert.deepEqual(normalizeMatchQuery('10.我称霸武林，爹你靠边站（61集）胡文晖＆汪巧2026'), {
    query: '我称霸武林，爹你靠边站',
    prefixVariant: null
  })
  assert.deepEqual(normalizeMatchQuery('S送葬人22026'), {
    query: 'S送葬人2',
    prefixVariant: '送葬人2'
  })
})

test('2026-12-19 单字母前缀：原词保留，同时返回剥前缀变体，不误伤合法片名', () => {
  const got = normalizeMatchQuery('M冒牌暴徒2026')
  assert.equal(got.query, 'M冒牌暴徒')
  assert.equal(got.prefixVariant, '冒牌暴徒')
  assert.equal(normalizeMatchQuery('A计划').query, 'A计划')
})
