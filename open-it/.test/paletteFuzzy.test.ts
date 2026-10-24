import { describe, expect, it } from 'vitest'
import { fuzzyScore } from '@/app/Palette/fuzzy'

describe('fuzzyScore', () => {
  it('空查询命中一切（0 分）', () => {
    expect(fuzzyScore('', '任意')).toBe(0)
  })

  it('子序列命中与不命中', () => {
    expect(fuzzyScore('设置', '打开设置')).not.toBeNull()
    expect(fuzzyScore('设历', '打开设置')).toBeNull()
  })

  it('连续命中与起始命中加分', () => {
    const contiguous = fuzzyScore('set', 'set-theme')
    const scattered = fuzzyScore('set', 's-o-m-e-t-h')
    const prefix = fuzzyScore('o', 'open')
    expect(contiguous!).toBeGreaterThan(scattered!)
    expect(prefix!).toBeGreaterThan(1)
  })
})
