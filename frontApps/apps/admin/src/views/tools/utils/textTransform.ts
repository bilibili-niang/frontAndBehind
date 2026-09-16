// 文本与编码转换内核（W2 base64/url/roman/base/list 工具共用，纯函数）

// —— Base64（Unicode 安全：UTF-8 字节流编解码，不爆栈的循环写法）——

export function base64Encode(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export function base64Decode(input: string): string {
  const binary = atob(input.trim())
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

// —— URL 编解码（组件级编码，空格转 %20）——

export const urlEncode = (input: string): string => encodeURIComponent(input)
export const urlDecode = (input: string): string => decodeURIComponent(input)

// —— 罗马数字（1~3999）——

const ROMAN_VALUES: [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
]

export function numberToRoman(num: number): string {
  if (!Number.isInteger(num) || num < 1 || num > 3999) {
    throw new Error('仅支持 1~3999 的整数')
  }
  let rest = num
  let result = ''
  for (const [value, symbol] of ROMAN_VALUES) {
    while (rest >= value) {
      result += symbol
      rest -= value
    }
  }
  return result
}

export function romanToNumber(roman: string): number {
  const normalized = roman.trim().toUpperCase()
  if (!/^[MDCLXVI]+$/.test(normalized)) throw new Error('不是合法的罗马数字')
  let i = 0
  let result = 0
  for (const [value, symbol] of ROMAN_VALUES) {
    while (normalized.startsWith(symbol, i)) {
      result += value
      i += symbol.length
    }
  }
  // 严格校验：往返一致才认可（防 IIII/IM 这类畸形输入静默给出错值）
  if (i !== normalized.length || numberToRoman(result) !== normalized) {
    throw new Error('不是合法的罗马数字')
  }
  return result
}

// —— 进制转换（2~36）——

export function convertBase(input: string, fromRadix: number, toRadix: number): string {
  const radixValid = (r: number) => Number.isInteger(r) && r >= 2 && r <= 36
  if (!radixValid(fromRadix) || !radixValid(toRadix)) throw new Error('进制范围 2~36')
  const normalized = input.trim().toLowerCase().replace(/^0[xbo]/, '')
  if (!normalized || !normalized.startsWith('-') && /[+-]/.test(normalized)) {
    throw new Error('不是合法数字')
  }
  let num: number
  try {
    num = Number.parseInt(normalized, fromRadix)
  } catch {
    throw new Error(`不是合法的 ${fromRadix} 进制数`)
  }
  if (!Number.isFinite(num)) throw new Error(`不是合法的 ${fromRadix} 进制数`)
  return num.toString(toRadix).toUpperCase()
}

/** 常用进制一键输出（2/8/10/16） */
export function commonBases(input: string, fromRadix: number): { label: string; value: string }[] {
  return [2, 8, 10, 16].map((r) => ({ label: `${r} 进制`, value: convertBase(input, fromRadix, r) }))
}

// —— 列表行处理（list-converter）——

export interface ListTransformOptions {
  trim: boolean
  removeEmpty: boolean
  dedupe: boolean
  sort: 'none' | 'asc' | 'desc' | 'length-asc' | 'length-desc'
  caseTransform: 'none' | 'lower' | 'upper'
  prefix: string
  suffix: string
  separator: string
}

export const DEFAULT_LIST_OPTIONS: ListTransformOptions = {
  trim: true,
  removeEmpty: true,
  dedupe: false,
  sort: 'none',
  caseTransform: 'none',
  prefix: '',
  suffix: '',
  separator: '\n'
}

export function transformList(input: string, options: ListTransformOptions): string {
  let lines = input.split(/\r?\n/)
  if (options.trim) lines = lines.map((l) => l.trim())
  if (options.removeEmpty) lines = lines.filter((l) => l !== '')
  if (options.caseTransform === 'lower') lines = lines.map((l) => l.toLowerCase())
  if (options.caseTransform === 'upper') lines = lines.map((l) => l.toUpperCase())
  if (options.dedupe) lines = [...new Set(lines)]
  switch (options.sort) {
    case 'asc': lines = [...lines].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')); break
    case 'desc': lines = [...lines].sort((a, b) => b.localeCompare(a, 'zh-Hans-CN')); break
    case 'length-asc': lines = [...lines].sort((a, b) => a.length - b.length); break
    case 'length-desc': lines = [...lines].sort((a, b) => b.length - a.length); break
    default: break
  }
  if (options.prefix || options.suffix) lines = lines.map((l) => `${options.prefix}${l}${options.suffix}`)
  return lines.join(options.separator)
}
