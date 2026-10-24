import { describe, expect, it } from 'vitest'
import { bestForegroundOn, contrastRatio, parseHexColor } from '@/utils/contrast'

describe('contrast 护栏', () => {
  it('hex 解析：3 位/6 位/非法', () => {
    expect(parseHexColor('#4c62f5')).toEqual([76, 98, 245])
    expect(parseHexColor('#fff')).toEqual([255, 255, 255])
    expect(parseHexColor('blue')).toBeNull()
    expect(parseHexColor('#12345')).toBeNull()
  })

  it('黑白对比度基准', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1)
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 2)
  })

  it('深色底取白字、浅色底取黑字、琥珀黄对白字不达标', () => {
    expect(bestForegroundOn('#1a3a6b').color).toBe('#ffffff')
    expect(bestForegroundOn('#f5e6c8').color).toBe('#000000')
    const amber = bestForegroundOn('#c28a1d')
    expect(amber.color).toBe('#000000')
    expect(amber.passesAA).toBe(true)
  })
})
