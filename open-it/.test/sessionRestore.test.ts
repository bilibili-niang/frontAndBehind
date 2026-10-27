// 会话恢复纯函数测试：序列化往返 / 损坏数据容错 / 恢复计划保序（含文件丢失分支）
import { describe, expect, it } from 'vitest'
import { parseSession, restorePlan, serializeSession } from '../src/composables/useSessionRestore'

describe('serializeSession / parseSession 往返', () => {
  it('保存 → 解析还原 paths 与激活态', () => {
    const raw = serializeSession(['C:\\a.txt', 'C:\\b.md'], 'C:\\a.txt', 1700000000000)
    expect(parseSession(raw)).toEqual({
      paths: ['C:\\a.txt', 'C:\\b.md'],
      activePath: 'C:\\a.txt',
      savedAt: 1700000000000,
    })
  })

  it('无激活标签（停在首页）→ activePath null 往返', () => {
    expect(parseSession(serializeSession(['C:\\a.txt'], null))).toEqual({
      paths: ['C:\\a.txt'],
      activePath: null,
      savedAt: expect.any(Number),
    })
  })
})

describe('parseSession 容错（整体作废，不字段级兜底）', () => {
  it('null / 非 JSON / 非对象 → null', () => {
    expect(parseSession(null)).toBeNull()
    expect(parseSession('{broken')).toBeNull()
    expect(parseSession('42')).toBeNull()
    expect(parseSession('"str"')).toBeNull()
  })

  it('paths 缺失 / 非 string 元素 / activePath 类型错 → null', () => {
    expect(parseSession('{"activePath":null,"savedAt":1}')).toBeNull()
    expect(parseSession('{"paths":[1,2],"activePath":null}')).toBeNull()
    expect(parseSession('{"paths":["a"],"activePath":3}')).toBeNull()
  })
})

describe('restorePlan（文件丢失分支）', () => {
  it('混合存在/缺失：保序分列', () => {
    const plan = restorePlan(['C:\\在.txt', 'C:\\丢.txt', 'C:\\也在.md'], {
      'C:\\在.txt': true,
      'C:\\丢.txt': false,
      'C:\\也在.md': true,
    })
    expect(plan.open).toEqual(['C:\\在.txt', 'C:\\也在.md'])
    expect(plan.missing).toEqual(['C:\\丢.txt'])
  })

  it('全部缺失 / 全部存在 / 空列表', () => {
    expect(restorePlan(['a', 'b'], { a: false, b: false })).toEqual({ open: [], missing: ['a', 'b'] })
    expect(restorePlan(['a'], { a: true })).toEqual({ open: ['a'], missing: [] })
    expect(restorePlan([], {})).toEqual({ open: [], missing: [] })
  })
})
