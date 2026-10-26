// @vitest-environment jsdom
// useShortcuts 的 media 键位分发：活动标签是 media 才分发 'openit/media-key'，输入框聚焦不抢键
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ isFullscreen: async () => false, setFullscreen: vi.fn() }),
}))
vi.mock('../src/composables/useFileOpen', () => ({ openViaDialog: vi.fn() }))

import { handleShortcut } from '../src/composables/useShortcuts'
import { useTabsStore } from '../src/stores/tabs'

function listenOnce(handler: (e: Event) => void): void {
  window.addEventListener('openit/media-key', handler)
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('useShortcuts media 键位', () => {
  it('活动标签是 media 时空格分发 space 并 preventDefault', () => {
    const tabs = useTabsStore()
    tabs.createTab('C:\\v\\a.mp4', 'a.mp4', 'media')
    const received: string[] = []
    listenOnce((e) => received.push((e as CustomEvent<string>).detail))

    const e = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
    Object.defineProperty(e, 'target', { value: document.body })
    handleShortcut(e)
    expect(received).toEqual(['space'])
    expect(e.defaultPrevented).toBe(true)
  })

  it('非 media 标签（text）不分发', () => {
    const tabs = useTabsStore()
    tabs.createTab('C:\\v\\a.ts', 'a.ts', 'text')
    const received: string[] = []
    listenOnce((e) => received.push((e as CustomEvent<string>).detail))

    const e = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
    Object.defineProperty(e, 'target', { value: document.body })
    handleShortcut(e)
    expect(received).toEqual([])
    expect(e.defaultPrevented).toBe(false)
  })

  it('焦点在输入框/按钮上不抢键', () => {
    const tabs = useTabsStore()
    tabs.createTab('C:\\v\\a.mp4', 'a.mp4', 'media')
    const received: string[] = []
    listenOnce((e) => received.push((e as CustomEvent<string>).detail))

    for (const tag of ['INPUT', 'BUTTON']) {
      const el = document.createElement(tag)
      document.body.append(el)
      const e = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
      Object.defineProperty(e, 'target', { value: el })
      handleShortcut(e)
      el.remove()
    }
    expect(received).toEqual([])
  })

  it('方向键映射 left/right/up/down，M 键映射 mute', () => {
    const tabs = useTabsStore()
    tabs.createTab('C:\\v\\a.mp4', 'a.mp4', 'media')
    const received: string[] = []
    const listener = (e: Event): void => received.push((e as CustomEvent<string>).detail)
    window.addEventListener('openit/media-key', listener)

    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'm']) {
      const e = new KeyboardEvent('keydown', { key, cancelable: true })
      Object.defineProperty(e, 'target', { value: document.body })
      handleShortcut(e)
    }
    window.removeEventListener('openit/media-key', listener)
    expect(received).toEqual(['left', 'right', 'up', 'down', 'm'])
  })
})
