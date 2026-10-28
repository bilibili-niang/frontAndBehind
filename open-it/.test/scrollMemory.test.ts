// 滚动记忆纯函数测试：序列化往返 / 损坏数据容错 / LRU 容量淘汰
import { describe, expect, it } from 'vitest'
import { capScrollMap, parseScrollMap, serializeScrollMap } from '../src/composables/scrollMemory'

describe('serializeScrollMap / parseScrollMap 往返', () => {
  it('保存 → 解析还原路径与位置', () => {
    const map = {
      'C:\\a.txt': { y: 42, at: 1700000000000 },
      'C:\\b.md': { y: 1024.5, at: 1700000001000 },
    }
    expect(parseScrollMap(serializeScrollMap(map))).toEqual(map)
  })

  it('空表 → null 往返', () => {
    expect(parseScrollMap(null)).toEqual({})
    expect(parseScrollMap('{}')).toEqual({})
  })
})

describe('parseScrollMap 容错（整体/单条作废，不兜底）', () => {
  it('非 JSON / 非对象 / 数组 → 空表', () => {
    expect(parseScrollMap('{broken')).toEqual({})
    expect(parseScrollMap('42')).toEqual({})
    expect(parseScrollMap('[]')).toEqual({})
  })

  it('y 非数字 / 条目非对象 → 该条丢弃', () => {
    expect(parseScrollMap('{"a":{"y":"x","at":1}}')).toEqual({})
    expect(parseScrollMap('{"a":{"y":null,"at":1},"b":{"y":3,"at":2}}')).toEqual({ b: { y: 3, at: 2 } })
    expect(parseScrollMap('{"a":5,"b":{"y":3,"at":2}}')).toEqual({ b: { y: 3, at: 2 } })
  })
})

describe('capScrollMap（LRU：at 最旧淘汰）', () => {
  it('未超限原样返回', () => {
    const map = { a: { y: 1, at: 1 }, b: { y: 2, at: 2 } }
    expect(capScrollMap(map, 2)).toBe(map)
  })

  it('超限保留 at 最新的 max 条', () => {
    const map: Record<string, { y: number; at: number }> = {
      old1: { y: 1, at: 1 },
      old2: { y: 2, at: 2 },
      keep1: { y: 3, at: 3 },
      keep2: { y: 4, at: 4 },
    }
    expect(capScrollMap(map, 2)).toEqual({
      keep1: { y: 3, at: 3 },
      keep2: { y: 4, at: 4 },
    })
  })
})
