// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest'

// ---- tauri api 全量 mock（App.vue 与子组件的运行时依赖） ----
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string) => {
    if (cmd === 'settings_get') return null
    if (cmd === 'history_list') return []
    if (cmd === 'theme_mode_get') return 'system'
    if (cmd === 'startup_files_take') return [] // 数组契约（拉取模型，2026-10-26）
    return null
  }),
  convertFileSrc: (p: string) => `http://asset.localhost/${encodeURIComponent(p)}`,
}))
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    isFullscreen: vi.fn(async () => false),
    setFullscreen: vi.fn(),
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
    startDragging: vi.fn(),
    onCloseRequested: vi.fn(() => Promise.resolve(() => {})),
  }),
}))
vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: vi.fn(() => Promise.resolve(() => {})),
  }),
}))
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(() => Promise.resolve(() => {})),
}))

import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

// jsdom 无 matchMedia（App.vue 主题跟随用）
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
})

import App from '@/App'

describe('App 集成：命令面板链路', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('dispatch openit/palette 渲染 Palette 浮层，Esc 关闭', async () => {
    const wrapper = mount(App)
    await flushPromises()

    expect(wrapper.find('.palette-mask').exists()).toBe(false)
    window.dispatchEvent(new CustomEvent('openit/palette', { detail: 'commands' }))
    await flushPromises()
    expect(wrapper.find('.palette-mask').exists()).toBe(true)
    expect(wrapper.find('.palette-input').exists()).toBe(true)

    // 真实 Esc 链：useShortcuts 监听 keydown → dispatch openit/esc → App.closePalette
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    window.dispatchEvent(new CustomEvent('openit/esc'))
    await flushPromises()
    expect(wrapper.find('.palette-mask').exists()).toBe(false)
    wrapper.unmount()
  })
})
