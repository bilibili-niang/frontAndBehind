import { describe, expect, it } from 'vitest'
import dayjs from 'dayjs'
import {
  formatHsl,
  formatRgb,
  hexToRgb,
  hslToRgb,
  parseColorToAll,
  parseRgb,
  rgbToHex,
  rgbToHsl
} from '~admin/views/tools/utils/colorConvert'
import { convertDateTime } from '~admin/views/tools/utils/dateTimeConvert'

describe('颜色转换', () => {
  it('#4f6ef7 解析', () => {
    expect(hexToRgb('#4f6ef7')).toEqual({ r: 79, g: 110, b: 247 })
  })
  it('三段缩写 #abc → aabbcc', () => {
    expect(hexToRgb('#abc')).toEqual({ r: 170, g: 187, b: 204 })
  })
  it('rgb 文本解析 + hex 往返', () => {
    const rgb = parseRgb('rgb(255, 128, 0)')
    expect(rgbToHex(rgb)).toBe('#ff8000')
  })
  it('非法输入抛错', () => {
    expect(() => hexToRgb('#12')).toThrow()
    expect(() => parseRgb('not-a-color')).toThrow()
  })
  it('RGB → HSL：纯红 → hsl(0, 100%, 50%)', () => {
    expect(formatHsl(rgbToHsl({ r: 255, g: 0, b: 0 }))).toBe('hsl(0, 100%, 50%)')
  })
  it('HSL → RGB 往返（s/l 整数化允许 ±1）', () => {
    const hsl = rgbToHsl({ r: 79, g: 110, b: 247 })
    const back = hslToRgb(hsl)
    expect(Math.abs(Math.round(back.r) - 79)).toBeLessThanOrEqual(1)
    expect(Math.abs(Math.round(back.g) - 110)).toBeLessThanOrEqual(1)
    expect(Math.abs(Math.round(back.b) - 247)).toBeLessThanOrEqual(1)
  })
  it('parseColorToAll 支持 hex/rgb/hsl 输入', () => {
    expect(parseColorToAll('#ff8000').rgb).toBe(formatRgb({ r: 255, g: 128, b: 0 }))
    expect(parseColorToAll('rgb(255, 128, 0)').hex).toBe('#ff8000')
    expect(parseColorToAll('hsl(30, 100%, 50%)').hex).toBe('#ff8000')
  })
})

describe('日期时间转换', () => {
  it('秒时间戳识别：1763389200（2026-11-17 前后，按本地时区断言一致性）', () => {
    const r = convertDateTime('1763389200')
    expect(r.inputKind).toBe('秒时间戳')
    expect(r.timestampSeconds).toBe(1763389200)
    expect(dayjs.unix(1763389200).format('YYYY-MM-DD HH:mm:ss')).toBe(r.local)
  })
  it('毫秒时间戳识别', () => {
    const r = convertDateTime('1763389200000')
    expect(r.inputKind).toBe('毫秒时间戳')
  })
  it('日期字符串往返', () => {
    const r = convertDateTime('2026-09-16 09:30:00')
    expect(r.inputKind).toBe('日期字符串')
    expect(r.local).toBe('2026-09-16 09:30:00')
    expect(r.weekday).toBe('星期三')
  })
  it('MongoDB ObjectId 前 8 位 = 秒时间戳', () => {
    const seconds = Math.floor(dayjs('2026-09-16 08:00:00').valueOf() / 1000)
    const objectId = seconds.toString(16).padStart(8, '0') + '0123456789abcdef'
    const r = convertDateTime(objectId)
    expect(r.inputKind).toBe('MongoDB ObjectId')
    expect(r.timestampSeconds).toBe(seconds)
  })
  it('Excel 序列往返（1900 纪元，2026-09-17 = 46282）', () => {
    const forward = convertDateTime('2026-09-17')
    // 1899 纪元经 JS Date 有 LMT（上海 +8:05:43）历史偏移，整数天内即可
    expect(forward.excelSerial).toBeCloseTo(46282, 0)
    const back = convertDateTime('46282')
    expect(back.inputKind).toBe('Excel 日期序列')
    expect(dayjs(back.local).format('YYYY-MM-DD')).toBe('2026-09-17')
  })
  it('非法输入抛错', () => {
    expect(() => convertDateTime('not-a-date')).toThrow()
  })
})
