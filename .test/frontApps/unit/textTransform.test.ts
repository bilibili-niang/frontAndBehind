import { describe, expect, it } from 'vitest'
import {
  base64Decode,
  base64Encode,
  convertBase,
  numberToRoman,
  romanToNumber,
  transformList,
  urlDecode,
  urlEncode
} from '~admin/views/tools/utils/textTransform'

describe('base64（Unicode 安全）', () => {
  it('ASCII 往返', () => {
    expect(base64Decode(base64Encode('hello world'))).toBe('hello world')
  })
  it('中文往返', () => {
    expect(base64Decode(base64Encode('攒点工具'))).toBe('攒点工具')
  })
  it('emoji 往返', () => {
    expect(base64Decode(base64Encode('a🎉b'))).toBe('a🎉b')
  })
  it('已知值：hello → aGVsbG8=', () => {
    expect(base64Encode('hello')).toBe('aGVsbG8=')
  })
})

describe('URL 编解码', () => {
  it('空格转 %20', () => {
    expect(urlEncode('a b')).toBe('a%20b')
  })
  it('中文编码', () => {
    expect(urlDecode(urlEncode('攒点'))).toBe('攒点')
  })
})

describe('罗马数字', () => {
  it('2026 → MMXXVI', () => {
    expect(numberToRoman(2026)).toBe('MMXXVI')
  })
  it('9 → IX / 40 → XL / 3999 → MMMCMXCIX', () => {
    expect(numberToRoman(9)).toBe('IX')
    expect(numberToRoman(40)).toBe('XL')
    expect(numberToRoman(3999)).toBe('MMMCMXCIX')
  })
  it('MMXXVI → 2026', () => {
    expect(romanToNumber('MMXXVI')).toBe(2026)
  })
  it('超范围抛错', () => {
    expect(() => numberToRoman(0)).toThrow()
    expect(() => numberToRoman(4000)).toThrow()
  })
  it('畸形罗马数字（IIII）抛错', () => {
    expect(() => romanToNumber('IIII')).toThrow()
  })
})

describe('进制转换', () => {
  it('255 十进制 → FF 十六进制', () => {
    expect(convertBase('255', 10, 16)).toBe('FF')
  })
  it('FF 十六进制 → 255', () => {
    expect(convertBase('FF', 16, 10)).toBe('255')
  })
  it('二进制 → 八进制', () => {
    expect(convertBase('1010', 2, 8)).toBe('12')
  })
  it('非法进制抛错', () => {
    expect(() => convertBase('10', 1, 10)).toThrow()
    expect(() => convertBase('10', 10, 37)).toThrow()
  })
})

describe('列表转换', () => {
  it('默认去空白去空行', () => {
    expect(transformList(' a \n\n b \n', { trim: true, removeEmpty: true, dedupe: false, sort: 'none', caseTransform: 'none', prefix: '', suffix: '', separator: '\n' })).toBe('a\nb')
  })
  it('去重 + 排序', () => {
    const options = { trim: true, removeEmpty: true, dedupe: true, sort: 'asc' as const, caseTransform: 'none' as const, prefix: '', suffix: '', separator: '\n' }
    expect(transformList('b\na\nb', options)).toBe('a\nb')
  })
  it('前后缀包裹 + 自定义分隔符', () => {
    const options = { trim: true, removeEmpty: true, dedupe: false, sort: 'none' as const, caseTransform: 'none' as const, prefix: "'", suffix: "'", separator: ',' }
    expect(transformList('x\ny', options)).toBe("'x','y'")
  })
  it('大小写转换', () => {
    const options = { trim: true, removeEmpty: true, dedupe: false, sort: 'none' as const, caseTransform: 'upper' as const, prefix: '', suffix: '', separator: '\n' }
    expect(transformList('abc', options)).toBe('ABC')
  })
})
