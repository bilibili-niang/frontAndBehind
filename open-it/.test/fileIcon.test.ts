import { describe, expect, it } from 'vitest'
import { ICON_BADGE, ICON_SYMBOL, iconForFile, iconForKind, type IconKind } from '../src/utils/fileIcon'
import { fileExtension, viewerKindForFile, type ViewerKind } from '../src/viewers/registry'

describe('fileIcon 类型映射', () => {
  it('iconForKind 与 ViewerKind 一一对应（tab 场景，含 binary 修正）', () => {
    const kinds: ViewerKind[] = [
      'text',
      'markdown',
      'csv',
      'sheet',
      'word',
      'xmind',
      'pdf',
      'image',
      'media',
      'model',
      'binary',
    ]
    for (const k of kinds) expect(iconForKind(k)).toBe(k)
  })

  it('iconForFile 静态路由：专属 viewer 类型', () => {
    expect(iconForFile('a.md')).toBe('markdown')
    expect(iconForFile('b.csv')).toBe('csv')
    expect(iconForFile('c.xlsx')).toBe('sheet')
    expect(iconForFile('d.docx')).toBe('word')
    expect(iconForFile('e.pdf')).toBe('pdf')
    expect(iconForFile('f.xmind')).toBe('xmind')
    expect(iconForFile('g.png')).toBe('image')
    expect(iconForFile('h.mp4')).toBe('media')
    expect(iconForFile('i.glb')).toBe('model')
    expect(iconForFile('j.zip')).toBe('binary')
  })

  it('iconForFile：text 家族中代码类细分 code，纯文本保持 text', () => {
    expect(iconForFile('app.tsx')).toBe('code')
    expect(iconForFile('lib.rs')).toBe('code')
    expect(iconForFile('config.json')).toBe('code')
    expect(iconForFile('notes.txt')).toBe('text')
    expect(iconForFile('no-ext')).toBe('text')
  })

  it('iconForFile 与 viewerKindForFile 对非 text 类型完全一致', () => {
    const samples = [
      'a.md',
      'b.csv',
      'c.xlsx',
      'd.docx',
      'e.pdf',
      'f.xmind',
      'g.png',
      'h.mp4',
      'i.glb',
      'j.zip',
      'k.fbx',
    ]
    for (const name of samples) {
      const kind = viewerKindForFile(name)
      if (kind !== 'text') expect(iconForFile(name)).toBe(kind)
      expect(fileExtension(name).length).toBeGreaterThan(0)
    }
  })

  it('badge 与 symbol 互斥且覆盖全部 IconKind（渲染分支不漏）', () => {
    const all: IconKind[] = [
      'text',
      'code',
      'markdown',
      'csv',
      'sheet',
      'word',
      'xmind',
      'pdf',
      'image',
      'media',
      'model',
      'binary',
    ]
    for (const k of all) {
      const isBadge = k in ICON_BADGE
      const isSymbol = k in ICON_SYMBOL
      expect(isBadge !== isSymbol).toBe(true)
    }
  })
})
