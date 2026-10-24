import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSettingsStore } from '@/stores/settings'

describe('settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('默认值与设置回写', () => {
    const s = useSettingsStore()
    s.load()
    expect(s.theme).toBe('system')
    expect(s.fontSize).toBe(13)
    expect(s.markdownParser).toBe('markdown-it')
    s.setTheme('dark')
    s.setFontSize(16)
    s.setMarkdownParser('marked')
    s.toggleLineWrap()
    expect(s.theme).toBe('dark')
    expect(s.fontSize).toBe(16)
    expect(s.lineWrap).toBe(true)
  })

  it('持久化恢复', () => {
    const s = useSettingsStore()
    s.load()
    s.setTheme('light')
    s.setFontSize(20)
    const s2 = useSettingsStore()
    s2.load()
    expect(s2.theme).toBe('light')
    expect(s2.fontSize).toBe(20)
  })

  it('非法持久化数据回落默认（字号夹取 10~28）', () => {
    localStorage.setItem(
      'openit.settings.v1',
      JSON.stringify({ theme: 'hacker', fontSize: 999, fontFamily: 'weird', lineWrap: 'yes' })
    )
    const s = useSettingsStore()
    s.load()
    expect(s.theme).toBe('system')
    expect(s.fontSize).toBe(28)
    expect(s.fontFamily).toBe('jetbrains')
    expect(s.lineWrap).toBe(false)
  })
})
