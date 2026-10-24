import { describe, expect, it } from 'vitest'
import {
  BYTES_PER_ROW,
  hexByte,
  hexOffset,
  hexRowCount,
  hexRows,
  printableChar,
} from '@/viewers/hex/hexData'

describe('hexData（M3 hex 兜底视图数据）', () => {
  it('printableChar：可打印保留，控制位/高位替换 "."', () => {
    expect(printableChar(0x41)).toBe('A')
    expect(printableChar(0x7e)).toBe('~')
    expect(printableChar(0x20)).toBe(' ')
    expect(printableChar(0x00)).toBe('.')
    expect(printableChar(0x1f)).toBe('.')
    expect(printableChar(0x7f)).toBe('.')
    expect(printableChar(0xe4)).toBe('.')
  })

  it('hexByte：大写两位', () => {
    expect(hexByte(0)).toBe('00')
    expect(hexByte(0x0a)).toBe('0A')
    expect(hexByte(0xff)).toBe('FF')
  })

  it('hexOffset：8 位大写十六进制', () => {
    expect(hexOffset(0)).toBe('00000000')
    expect(hexOffset(0x1a2b3c4d)).toBe('1A2B3C4D')
  })

  it('hexRows：16B 一行，offset 正确，行尾短排占位对齐', () => {
    const bytes = new Uint8Array(35)
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = i + 1
    const rows = hexRows(bytes, 0)
    expect(rows).toHaveLength(3) // 35B → 16+16+3
    expect(rows[0].offset).toBe(0)
    expect(rows[1].offset).toBe(16)
    expect(rows[2].offset).toBe(32)
    // 首行 16 个 hex 全满
    expect(rows[0].hex).toHaveLength(BYTES_PER_ROW)
    expect(rows[0].hex[0]).toBe('01')
    // 末行 3 个有效 + 13 个空占位（33/34/35 = !"#）
    expect(rows[2].hex[0]).toBe('21')
    expect(rows[2].hex[2]).toBe('23')
    expect(rows[2].hex[3]).toBe('')
    expect(rows[2].ascii).toBe('!"#')
  })

  it('hexRows：非零起始 offset 透传', () => {
    const rows = hexRows(new Uint8Array([0xff]), 1024)
    expect(rows[0].offset).toBe(1024)
    expect(rows[0].ascii).toBe('.')
  })

  it('hexRows：空输入 → 空行集', () => {
    expect(hexRows(new Uint8Array(0), 0)).toEqual([])
  })

  it('hexRowCount：向上取整', () => {
    expect(hexRowCount(0)).toBe(0)
    expect(hexRowCount(1)).toBe(1)
    expect(hexRowCount(16)).toBe(1)
    expect(hexRowCount(17)).toBe(2)
    expect(hexRowCount(2 ** 30)).toBe(2 ** 26)
  })
})
