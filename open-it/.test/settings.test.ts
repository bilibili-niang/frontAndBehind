import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  useSettingsStore,
  configureSettingsPersistence,
  type SettingsPersistence,
} from '@/stores/settings'

/** 内存持久化端口（生产实现 = services/bridge 走 SQLite） */
function memoryPersistence(): SettingsPersistence & { dump(): Map<string, string> } {
  const store = new Map<string, string>()
  return {
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => void store.set(key, value),
    dump: () => store,
  }
}

describe('settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    configureSettingsPersistence(memoryPersistence())
  })

  it('默认值与设置回写', async () => {
    const s = useSettingsStore()
    await s.load()
    expect(s.theme).toBe('system')
    expect(s.fontSize).toBe(13)
    expect(s.markdownParser).toBe('markdown-it')
    s.setTheme('dark')
    s.setFontSize(16)
    s.setMarkdownParser('marked')
    s.toggleLineWrap()
    await s.persist()
    expect(s.theme).toBe('dark')
    expect(s.fontSize).toBe(16)
    expect(s.lineWrap).toBe(true)
  })

  it('持久化恢复', async () => {
    const s = useSettingsStore()
    await s.load()
    s.setTheme('light')
    s.setFontSize(20)
    await s.persist()
    const s2 = useSettingsStore()
    await s2.load()
    expect(s2.theme).toBe('light')
    expect(s2.fontSize).toBe(20)
  })

  it('非法持久化数据整体回落默认（字号夹取 10~28）', async () => {
    const port = memoryPersistence()
    configureSettingsPersistence(port)
    port.dump().set('openit.settings.v2', JSON.stringify({ theme: 'hacker', fontSize: 999, fontFamily: 'weird', lineWrap: 'yes' }))
    const s = useSettingsStore()
    await s.load()
    expect(s.theme).toBe('system')
    expect(s.fontSize).toBe(28)
    expect(s.fontFamily).toBe('jetbrains')
    expect(s.lineWrap).toBe(false)
  })
})

describe('会话恢复开关（PRD §3.1）', () => {
  it('默认开且可关闭持久化', async () => {
    const s = useSettingsStore()
    await s.load()
    expect(s.restoreSession).toBe(true)
    s.setRestoreSession(false)
    await s.persist()
    const s2 = useSettingsStore()
    await s2.load()
    expect(s2.restoreSession).toBe(false)
  })
})
