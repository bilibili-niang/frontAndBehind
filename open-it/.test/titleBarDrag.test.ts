// @vitest-environment jsdom
// TitleBar 拖动排除回归：2026-10-27「设置下拉全部点不动」事故——设置浮层挂在
// header 内部，startDragging 的 mousedown 兜底把浮层内控件按压全部劫持成窗口拖动。
// 锁死：浮层内 mousedown 不触发 startDragging；titlebar 空白区仍触发（拖动功能不回归）。
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const startDragging = vi.fn()

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    startDragging: (...args: unknown[]) => startDragging(...(args as [])),
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
    isFullscreen: vi.fn(async () => false),
    setFullscreen: vi.fn(),
    onCloseRequested: vi.fn(() => Promise.resolve(() => {})),
  }),
}))
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async () => null),
}))
vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: vi.fn(() => Promise.resolve(() => {})),
  }),
}))

import TitleBar from '../src/app/TitleBar/TitleBar'

describe('TitleBar 拖动排除（设置浮层劫持事故回归）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    startDragging.mockClear()
  })

  async function mountWithTitlebar() {
    const wrapper = mount(TitleBar)
    await flushPromises()
    return wrapper
  }

  it('titlebar 空白区 mousedown → 原生拖动（兜底功能保持）', async () => {
    const wrapper = await mountWithTitlebar()
    await wrapper.find('.titlebar').trigger('mousedown', { button: 0 })
    expect(startDragging).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('button/tabbar 内 mousedown → 不触发拖动', async () => {
    const wrapper = await mountWithTitlebar()
    await wrapper.find('.win-btn').trigger('mousedown', { button: 0 })
    await wrapper.find('.tabbar').trigger('mousedown', { button: 0 })
    expect(startDragging).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('设置浮层内 mousedown → 不触发拖动（事故核心：下拉/滑杆可正常交互）', async () => {
    const wrapper = await mountWithTitlebar()
    // 打开设置浮层（挂在 header 内部）
    window.dispatchEvent(new CustomEvent('openit/toggle-settings'))
    await flushPromises()
    const mask = wrapper.find('.settings-mask')
    expect(mask.exists()).toBe(true)
    await mask.trigger('mousedown', { button: 0 })
    await wrapper.find('.settings-panel select').trigger('mousedown', { button: 0 })
    expect(startDragging).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
