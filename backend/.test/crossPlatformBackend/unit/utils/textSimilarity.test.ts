/**
 * textSimilarity 纯函数单测（2026-11-19 审查 P3 收敛配套）
 *
 * 覆盖：bigrams 集合构造 / jaccard / dice / anyTitleSimilar——
 * 全部零外呼纯函数，重点是「三处历史内联实现的口径不变」回归防线：
 *   ① marketEventAnalysis T1-7 演化合并（jaccard ≥0.5）
 *   ② marketEventAnalysis T2-11 交叉存疑（jaccard ≥0.5 any-pair）
 *   ③ titleMatcher L3 标题采纳（dice ≥0.75，单字符退化口径）
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   tsx --test ../../.test/crossPlatformBackend/unit/utils/textSimilarity.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { bigrams, jaccard, dice, anyTitleSimilar } from '@/utils/textSimilarity'

// ---------- bigrams ----------

test('bigrams：滑动窗口集合 + 空白剥离', () => {
  assert.deepEqual([...bigrams('黄金行情')].sort(), ['金行', '行情', '黄金'].sort())
  // 空白先剥离再切窗：「黄 金 行」→ 黄金/金行
  assert.deepEqual([...bigrams('黄 金 行')].sort(), ['金行', '黄金'].sort())
  assert.equal(bigrams('金').size, 0) // 单字符无 bigram
  assert.equal(bigrams('').size, 0)
})

// ---------- jaccard ----------

test('jaccard：完全相同=1 / 完全无关=0 / 部分重叠按 |∩|/|∪|', () => {
  assert.equal(jaccard('美联储加息', '美联储加息'), 1)
  // 单字符退化：双方均无 bigram → 0（无重叠证据不判相似）
  assert.equal(jaccard('金', '金'), 0)
  // 「黄金期货」vs「黄金现货」：bigram {黄金,金期,期货} vs {黄金,金现,现货} → 1/5
  assert.ok(Math.abs(jaccard('黄金期货', '黄金现货') - 1 / 5) < 1e-9)
  assert.equal(jaccard('美股大跌', '央行降准'), 0)
})

test('jaccard：≥0.5 阈值语义与 T1-7 演化合并口径一致', () => {
  // 同一事件的跟进报道（高分）应过阈值
  assert.ok(jaccard('美联储宣布加息25个基点', '美联储宣布加息25基点') >= 0.5)
  // 无关新闻（低分）不应过阈值
  assert.ok(jaccard('美联储宣布加息', '证监会发布新规') < 0.5)
})

// ---------- dice ----------

test('dice：完全相同=1 / 单字符退化口径（相等=1 否则=0）', () => {
  assert.equal(dice('贵州茅台', '贵州茅台'), 1)
  assert.equal(dice('金', '金'), 1) // titleMatcher 原实现：单字符相等=1
  assert.equal(dice('金', '银'), 0)
})

test('dice：Dice 系数 2|∩|/(|A|+|B|) 与 titleMatcher ≥0.75 采纳线兼容', () => {
  // 「黄金期货」vs「黄金现货」：交集 1 → 2*1/6 = 1/3（低于 Jaccard 的 1/5？——Dice 恒 ≥ Jaccard）
  assert.ok(Math.abs(dice('黄金期货', '黄金现货') - 2 / 6) < 1e-9)
  assert.ok(dice('黄金期货', '黄金现货') > jaccard('黄金期货', '黄金现货'))
  // 明显同标题变体应达采纳线附近
  assert.ok(dice('失去的孩子', '失去的孩子 ') >= 0.9)
})

// ---------- anyTitleSimilar ----------

test('anyTitleSimilar：任一对命中即 true（any-pair 短路口径）', () => {
  const a = ['美联储宣布加息25个基点', ' wholly-unrelated-a ']
  const b = [' wholly-unrelated-b ', '美联储宣布加息25基点']
  assert.equal(anyTitleSimilar(a, b), true)
  assert.equal(anyTitleSimilar(['证监会发布新规'], ['央行开展逆回购']), false)
  assert.equal(anyTitleSimilar([], ['任意']), false)
  assert.equal(anyTitleSimilar(['任意'], []), false)
})

test('anyTitleSimilar：自定义阈值透传', () => {
  // jaccard('黄金期货','黄金现货')=1/5=0.2 → 阈值 0.1 命中、0.5 不命中
  assert.equal(anyTitleSimilar(['黄金期货'], ['黄金现货'], 0.1), true)
  assert.equal(anyTitleSimilar(['黄金期货'], ['黄金现货'], 0.5), false)
})
