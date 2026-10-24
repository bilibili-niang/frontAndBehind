import { describe, expect, it } from 'vitest'
import { CsvAssembler, buildTable, parseCsvLine } from '@/viewers/csv/parseCsv'

describe('parseCsvLine（RFC 4180）', () => {
  it('基本拆分', () => {
    expect(parseCsvLine('a,b,c')).toEqual(['a', 'b', 'c'])
    expect(parseCsvLine('a,,c')).toEqual(['a', '', 'c'])
  })

  it('引号内逗号不拆分', () => {
    expect(parseCsvLine('a,"b,c",d')).toEqual(['a', 'b,c', 'd'])
  })

  it('双引号转义', () => {
    expect(parseCsvLine('a,"he said ""hi""",b')).toEqual(['a', 'he said "hi"', 'b'])
  })

  it('引号内换行符保留', () => {
    expect(parseCsvLine('a,"line1\nline2",b')).toEqual(['a', 'line1\nline2', 'b'])
  })
})

describe('CsvAssembler（跨行字段）', () => {
  it('引号未闭合时累积下一行', () => {
    const a = new CsvAssembler()
    expect(a.feed('a,"b')).toBeNull()
    expect(a.feed('c",d')).toEqual('a,"b\nc",d')
    expect(a.feed('e,f')).toEqual('e,f')
  })

  it('flush 吐出 EOF 未闭合残段', () => {
    const a = new CsvAssembler()
    a.feed('a,"unclosed')
    expect(a.flush()).toEqual('a,"unclosed')
  })
})

describe('buildTable（列对齐规则）', () => {
  it('缺列补空、多列截断', () => {
    const t = buildTable(['h1,h2,h3', 'a,b', 'x,y,z,extra'])
    expect(t.header).toEqual(['h1', 'h2', 'h3'])
    expect(t.rows[0]).toEqual(['a', 'b', ''])
    expect(t.rows[1]).toEqual(['x', 'y', 'z'])
  })

  it('空输入', () => {
    expect(buildTable([])).toEqual({ header: [], rows: [] })
  })
})
