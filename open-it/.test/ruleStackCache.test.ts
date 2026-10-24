import { describe, expect, it } from 'vitest'
import { CHECKPOINT_LINES, RuleStackCache } from '@/viewers/text/tokenize/ruleStackCache'

function stackOf(depth: number): { depth: number } {
  return { depth }
}

describe('RuleStackCache（检查点 500 行间隔）', () => {
  it('行 499/999/…（0-based）结束后产生检查点', () => {
    const c = new RuleStackCache()
    for (let i = 0; i < CHECKPOINT_LINES; i += 1) {
      c.rememberLineEnd(i, stackOf(i + 1))
    }
    // 行 499 是第 500 行（行号 0-based）→ (499+1) % 500 === 0
    expect(c.checkpointCount()).toBe(1)
    c.rememberLineEnd(499 + 1, stackOf(0))
    expect(c.checkpointCount()).toBe(1)
  })

  it('nearestCheckpointBefore：取 ≤ 目标的最近检查点', () => {
    const c = new RuleStackCache()
    for (let i = 0; i < 1200; i += 1) {
      c.rememberLineEnd(i, stackOf(i))
    }
    expect(c.checkpointCount()).toBe(2) // 499 / 999
    const near = c.nearestCheckpointBefore(700)
    expect(near?.line).toBe(499)
    expect(near?.stack).toEqual({ depth: 499 })
    const near2 = c.nearestCheckpointBefore(1000)
    expect(near2?.line).toBe(999)
    const none = c.nearestCheckpointBefore(400)
    expect(none).toBeNull()
  })

  it('lineEndOf：窗口内命中，窗口外未命中', () => {
    const c = new RuleStackCache()
    for (let i = 0; i < 100; i += 1) {
      c.rememberLineEnd(i, stackOf(i))
    }
    expect(c.lineEndOf(99)?.depth).toBe(99)
    expect(c.lineEndOf(0)?.depth).toBe(0)
  })

  it('lineEnds 窗口滚动淘汰（只留最近 1000 行）', () => {
    const c = new RuleStackCache()
    for (let i = 0; i < 2500; i += 1) {
      c.rememberLineEnd(i, stackOf(i))
    }
    expect(c.lineEndOf(0)).toBeNull() // 早已滚出窗口
    expect(c.lineEndOf(2499)?.depth).toBe(2499)
  })

  it('检查点 LRU 上限 64', () => {
    const c = new RuleStackCache()
    for (let i = 0; i < CHECKPOINT_LINES * 100; i += 1) {
      c.rememberLineEnd(i, stackOf(i))
    }
    expect(c.checkpointCount()).toBe(64)
    // 最老检查点已淘汰，最新可用
    const near = c.nearestCheckpointBefore(CHECKPOINT_LINES * 100)
    expect(near?.line).toBe(49999)
  })

  it('trimBefore 清理目标行前的窗口', () => {
    const c = new RuleStackCache()
    for (let i = 0; i < 50; i += 1) {
      c.rememberLineEnd(i, stackOf(i))
    }
    c.trimBefore(30)
    expect(c.lineEndOf(10)).toBeNull()
    expect(c.lineEndOf(30)?.depth).toBe(30)
  })

  it('重复 remember 同一行不产生重复检查点', () => {
    const c = new RuleStackCache()
    c.rememberLineEnd(499, stackOf(1))
    c.rememberLineEnd(499, stackOf(2))
    expect(c.checkpointCount()).toBe(1)
    expect(c.lineEndOf(499)?.depth).toBe(2)
  })
})
