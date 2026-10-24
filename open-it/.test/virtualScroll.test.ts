import { describe, expect, it } from 'vitest'
import {
  linesInViewport,
  offsetForLine,
  scrollTopForLine,
  totalHeight,
  visibleColumns,
  visibleRange,
} from '@/viewers/text/virtualScroll'

const base = {
  lineHeight: 20,
  viewportHeight: 600, // 30 行视口
  scrollTop: 0,
  totalLines: 100_000,
  overscanLines: 30,
}

describe('visibleRange', () => {
  it('顶部：含 overscan 上探不下探', () => {
    const r = visibleRange(base)
    expect(r.start).toBe(0)
    expect(r.end).toBe(30 + 30) // 视口 30 行 + 下侧 overscan 30
  })

  it('中部：上下各扩 overscan', () => {
    const r = visibleRange({ ...base, scrollTop: 48200 * 20 }) // 首行 48200
    expect(r.start).toBe(48200 - 30)
    expect(r.end).toBe(48200 + 30 + 30)
  })

  it('底部：end 截到 totalLines，start 不为负', () => {
    const r = visibleRange({ ...base, scrollTop: (100_000 - 10) * 20 })
    expect(r.end).toBe(100_000)
    expect(r.start).toBe(100_000 - 10 - 30)
  })

  it('scrollTop 为负时按 0 处理', () => {
    const r = visibleRange({ ...base, scrollTop: -500 })
    expect(r.start).toBe(0)
  })

  it('视口高于总行数：全量渲染不越界', () => {
    const r = visibleRange({ ...base, totalLines: 10, scrollTop: 0 })
    expect(r).toEqual({ start: 0, end: 10 })
  })

  it('totalLines 为 0 时区间收敛为空', () => {
    const r = visibleRange({ ...base, totalLines: 0 })
    expect(r.end).toBe(0)
    expect(r.start).toBe(0)
  })
})

describe('定位换算', () => {
  it('scrollTopForLine / offsetForLine 线性一致', () => {
    expect(scrollTopForLine(48200, 20)).toBe(964_000)
    expect(offsetForLine(48200, 20)).toBe(964_000)
    expect(offsetForLine(-3, 20)).toBe(0)
  })

  it('totalHeight', () => {
    expect(totalHeight(100_000, 20)).toBe(2_000_000)
    expect(totalHeight(-1, 20)).toBe(0)
  })

  it('linesInViewport 半行也算一行', () => {
    expect(linesInViewport(600, 20)).toBe(30)
    expect(linesInViewport(601, 20)).toBe(31)
    expect(linesInViewport(0, 20)).toBe(0)
  })
})

describe('visibleColumns 横向虚拟化', () => {
  it('按字符列切窗口', () => {
    const r = visibleColumns(400, 800, 8, 10_000)
    expect(r.start).toBe(50)
    expect(r.end).toBe(150)
  })

  it('maxLineLength 截断', () => {
    const r = visibleColumns(9_990 * 8, 800, 8, 10_000)
    expect(r.end).toBe(10_000)
  })

  it('空行 maxLineLength=0', () => {
    const r = visibleColumns(0, 800, 8, 0)
    expect(r.end).toBe(0)
    expect(r.start).toBe(0)
  })
})
