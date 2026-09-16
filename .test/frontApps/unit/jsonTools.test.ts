import { describe, expect, it } from 'vitest'
import {
  buildBasicAuthHeader,
  diffJson,
  jsonToCsv,
  markdownTableToCsv,
  parseCsv,
  parseJwt,
  recordsToMarkdownTable
} from '~admin/views/tools/utils/jsonTools'

describe('diffJson', () => {
  it('完全一致 → 无差异', () => {
    expect(diffJson({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toEqual([])
  })
  it('字段变更 / 新增 / 删除', () => {
    const rows = diffJson({ a: 1, b: 2, c: 3 }, { a: 1, b: 9, d: 4 })
    const kinds = Object.fromEntries(rows.map((r) => [r.path, r.kind]))
    expect(kinds['$.b']).toBe('changed')
    expect(kinds['$.c']).toBe('removed')
    expect(kinds['$.d']).toBe('added')
  })
  it('数组长度差异', () => {
    const rows = diffJson([1, 2, 3], [1, 2])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ path: '$[2]', kind: 'removed' })
  })
  it('类型变更', () => {
    const rows = diffJson({ a: 1 }, { a: '1' })
    expect(rows[0].kind).toBe('changed')
  })
})

describe('CSV 解析与生成', () => {
  it('基础解析', () => {
    const records = parseCsv('a,b\n1,2\n3,4')
    expect(records).toEqual([{ a: '1', b: '2' }, { a: '3', b: '4' }])
  })
  it('引号与逗号转义（RFC 4180）', () => {
    const records = parseCsv('name,note\n"张三, jr","含""引号"""')
    expect(records[0].name).toBe('张三, jr')
    expect(records[0].note).toBe('含"引号"')
  })
  it('CRLF 换行', () => {
    const records = parseCsv('a\r\n1\r\n')
    expect(records).toEqual([{ a: '1' }])
  })
  it('jsonToCsv 往返', () => {
    const csv = jsonToCsv('[{"name":"a","v":"1"},{"name":"b","v":"2"}]')
    expect(csv).toBe('name,v\na,1\nb,2')
  })
  it('含逗号字段加引号', () => {
    const csv = jsonToCsv('[{"name":"a,b"}]')
    expect(csv).toBe('name\n"a,b"')
  })
  it('非对象数组抛错', () => {
    expect(() => jsonToCsv('[1,2]')).toThrow()
  })
})

describe('Markdown 表格', () => {
  it('md → csv', () => {
    const csv = markdownTableToCsv('| a | b |\n| --- | --- |\n| 1 | 2 |')
    expect(csv).toBe('a,b\n1,2')
  })
  it('records → md 往返', () => {
    const md = recordsToMarkdownTable([{ a: '1', b: '2' }])
    expect(md).toBe('| a | b |\n| --- | --- |\n| 1 | 2 |')
  })
})

describe('JWT', () => {
  it('标准三段解析', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'
    const parsed = parseJwt(jwt)
    expect(parsed.header).toEqual({ alg: 'HS256', typ: 'JWT' })
    expect(parsed.payload).toEqual({ sub: '1234567890' })
    expect(parsed.signature).toBe('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c')
  })
  it('段数不对抛错', () => {
    expect(() => parseJwt('a.b')).toThrow()
  })
})

describe('Basic Auth', () => {
  it('user:pass → Basic dXNlcjpwYXNz', () => {
    expect(buildBasicAuthHeader('user', 'pass')).toBe('Basic dXNlcjpwYXNz')
  })
})
