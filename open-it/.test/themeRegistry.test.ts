import { describe, expect, it } from 'vitest'
import { CODE_THEMES, themesByType } from '@/viewers/text/tokenize/themeRegistry'

describe('themeRegistry', () => {
  it('全部主题 type 分组正确且 id 唯一', () => {
    const ids = new Set(CODE_THEMES.map((t) => t.id))
    expect(ids.size).toBe(CODE_THEMES.length)
    for (const t of CODE_THEMES) {
      expect(['dark', 'light']).toContain(t.type)
    }
  })

  it('深浅组各有 4 个且互不重叠', () => {
    const dark = themesByType('dark')
    const light = themesByType('light')
    expect(dark).toHaveLength(4)
    expect(light).toHaveLength(4)
    const darkIds = new Set(dark.map((t) => t.id))
    for (const t of light) expect(darkIds.has(t.id)).toBe(false)
  })
})
