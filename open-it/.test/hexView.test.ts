// @vitest-environment jsdom
// HexView 组件回归：2026-10-27「hex 视图全空白」事故——tab.size 曾不在 Tab 接口上，
// 运行时 undefined → totalRows=NaN → 渲染循环零次。本测试锁死「有 size 必须出字节行」。
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const readBytes = vi.fn(
  async (_sessionId: number, _offset: number, len: number) => Array.from({ length: len }, () => 65), // 全 0x41 'A'
)

// 滚动记忆 KV mock：内存模拟 get/set（viewer 卸载 flush 会触达）
const kv = new Map<string, string>()

vi.mock('@/services/bridge', () => ({
  readBytes: (...args: unknown[]) => readBytes(...(args as [number, number, number])),
  getSetting: async (key: string) => kv.get(key) ?? null,
  setSetting: async (key: string, value: string) => {
    kv.set(key, value)
  },
}))

import HexView from '../src/viewers/hex/HexView'
import type { Tab } from '../src/stores/tabs'

function makeTab(size: number | null, sessionId: number | null = 7): Tab {
  return {
    id: 't1',
    path: 'C:/d.bin',
    name: 'd.bin',
    sessionId,
    size,
    kind: 'binary',
    encoding: null,
    error: null,
    missing: false,
  }
}

beforeEach(() => {
  readBytes.mockClear()
})

describe('HexView 字节渲染（空白事故回归）', () => {
  it('size=64 → 渲染 4 行字节，含偏移与 ASCII 列', async () => {
    const w = mount(HexView, { props: { tab: makeTab(64) } })
    await Promise.resolve()
    await Promise.resolve()
    const rows = w.findAll('.hex-row')
    expect(rows.length).toBe(4) // ceil(64/16)
    expect(rows[0].find('.cell-offset').text()).toBe('00000000')
    expect(rows[0].find('.cell-ascii').text()).toContain('AAAA')
    expect(readBytes).toHaveBeenCalledWith(7, 0, 8192) // 首批 512 行 × 16B
    w.unmount()
  })

  it('size=null（会话未回填）→ 0 行且不崩溃、不发读取请求', async () => {
    const w = mount(HexView, { props: { tab: makeTab(null) } })
    await Promise.resolve()
    expect(w.findAll('.hex-row').length).toBe(0)
    expect(readBytes).not.toHaveBeenCalled()
    w.unmount()
  })
})
