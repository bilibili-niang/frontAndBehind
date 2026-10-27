// @vitest-environment jsdom
// App 集成：首启动 argv 文件拉取模型（竞态修复 2026-10-26）——mount 后取 startup_files_take 开标签
import { describe, expect, it, vi, beforeEach } from 'vitest'

// ---- tauri api 全量 mock（App.vue 与子组件的运行时依赖） ----
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string) => {
    if (cmd === 'settings_get') return null
    if (cmd === 'history_list') return []
    if (cmd === 'startup_files_take') return ['C:/x/首启动样本.wav']
    return null
  }),
  // MediaView 直读本地文件用（viewer 挂载即渲染链路依赖）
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

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
})

// jsdom 无媒体播放族实现（MediaView 卸载停播钩子会触发 not implemented 噪音）
HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve()) as unknown as typeof HTMLMediaElement.prototype.play
HTMLMediaElement.prototype.pause = vi.fn()
HTMLMediaElement.prototype.load = vi.fn()

import App from '@/App'
import { useTabsStore } from '@/stores/tabs'

describe('App 集成：首启动文件拉取', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('mount 后消费 startup_files_take 开标签（media 路径 → MediaView）', async () => {
    const wrapper = mount(App)
    await flushPromises()

    const tabs = useTabsStore()
    expect(tabs.tabs).toHaveLength(1)
    expect(tabs.tabs[0].kind).toBe('media')
    // 会话 mock 返回 null → openFilePath 走 catch 落错误态（契约失败直接展示不静默吞）
    expect(tabs.tabs[0].error).not.toBeNull()
    expect(wrapper.find('.media-view').exists()).toBe(true)
    wrapper.unmount()
  })
})
