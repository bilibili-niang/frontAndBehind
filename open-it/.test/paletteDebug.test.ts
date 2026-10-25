// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/services/bridge', () => ({
  readFileBytes: vi.fn(async () => []),
  getSetting: vi.fn(async () => null),
  setSetting: vi.fn(async () => undefined),
}))
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ isFullscreen: vi.fn(async () => false), setFullscreen: vi.fn() }),
}))

import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import Palette from '@/viewers/../app/Palette/Palette.vue'

describe('Palette 单测', () => {
  it('commands 模式渲染浮层与命令列表', async () => {
    setActivePinia(createPinia())
    const wrapper = mount(Palette, { props: { mode: 'commands' } })
    await flushPromises()
    console.log('PALETTE HTML:', wrapper.html().slice(0, 400))
    expect(wrapper.find('.palette-input').exists()).toBe(true)
  })
})
