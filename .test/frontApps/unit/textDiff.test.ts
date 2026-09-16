import { describe, expect, it } from 'vitest'
import { diffLines, diffStats } from '~admin/views/tools/utils/textDiff'

describe('diffLines', () => {
  it('完全一致', () => {
    const rows = diffLines('a\nb', 'a\nb')
    expect(rows.every((r) => r.kind === 'same')).toBe(true)
    expect(rows).toHaveLength(2)
  })
  it('修改一行 → 一删一增', () => {
    const rows = diffLines('a\nb\nc', 'a\nx\nc')
    const kinds = rows.map((r) => r.kind)
    expect(kinds).toEqual(['same', 'removed', 'added', 'same'])
  })
  it('纯新增尾部', () => {
    const rows = diffLines('a', 'a\nb')
    expect(rows[1]).toMatchObject({ kind: 'added', text: 'b' })
  })
  it('空文本 → 全部新增', () => {
    const rows = diffLines('', 'x')
    expect(rows).toHaveLength(1)
    expect(rows[0].kind).toBe('added')
  })
  it('行号正确', () => {
    const rows = diffLines('a\nb\nc', 'a\nc')
    // b 被删除：leftNo=2
    const removed = rows.find((r) => r.kind === 'removed')
    expect(removed?.leftNo).toBe(2)
  })
  it('超长文本抛错', () => {
    const big = Array.from({ length: 3001 }, (_, i) => String(i)).join('\n')
    expect(() => diffLines(big, big)).toThrow()
  })
})

describe('diffStats', () => {
  it('统计三类行数', () => {
    const rows = diffLines('a\nb', 'a\nx\ny')
    const stats = diffStats(rows)
    expect(stats.removed).toBe(1)
    expect(stats.added).toBe(2)
    expect(stats.unchanged).toBe(1)
  })
})
