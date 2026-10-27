// parseSheet 纯函数层测试：用 XLSX.write 在内存构造工作簿做往返校验（xlsx/xls 解码正确性）
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { loadWorkbook, sheetNamesOf, sheetToTable, SHEET_MAX_ROWS } from '../src/viewers/sheet/parseSheet'

function buildXlsxBytes(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new()
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name)
  }
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer)
}

describe('loadWorkbook / sheetNamesOf', () => {
  it('往返：构造的字节能解开且 sheet 顺序保持', () => {
    const bytes = buildXlsxBytes({ Sheet1: [['a']], 第二页: [['x']] })
    const wb = loadWorkbook(bytes)
    expect(sheetNamesOf(wb)).toEqual(['Sheet1', '第二页'])
  })
})

describe('sheetToTable', () => {
  it('首行作表头，数据行全字符串化（raw:false 显示语义）', () => {
    const wb = loadWorkbook(
      buildXlsxBytes({
        数据: [
          ['名称', '数量'],
          ['苹果', 3],
          ['香蕉', 12.5],
        ],
      }),
    )
    const t = sheetToTable(wb, '数据')
    expect(t.header).toEqual(['名称', '数量'])
    expect(t.rows).toEqual([
      ['苹果', '3'],
      ['香蕉', '12.5'],
    ])
    expect(t.truncated).toBe(false)
  })

  it('不存在的 sheet → 空表', () => {
    const wb = loadWorkbook(buildXlsxBytes({ S1: [['a']] }))
    expect(sheetToTable(wb, '不存在')).toEqual({ header: [], rows: [], truncated: false })
  })

  it('空 sheet → 空表不崩溃', () => {
    const wb = loadWorkbook(buildXlsxBytes({ 空: [] }))
    expect(sheetToTable(wb, '空')).toEqual({ header: [], rows: [], truncated: false })
  })

  it('超限截断：maxRows=1 时 3 数据行只留 1 行且标记 truncated', () => {
    const wb = loadWorkbook(buildXlsxBytes({ 大表: [['h'], ['r1'], ['r2'], ['r3']] }))
    const t = sheetToTable(wb, '大表', 1)
    expect(t.header).toEqual(['h'])
    expect(t.rows).toEqual([['r1']])
    expect(t.truncated).toBe(true)
  })

  it('默认上限常量与 CSV 视图对齐', () => {
    expect(SHEET_MAX_ROWS).toBe(100_000)
  })
})
