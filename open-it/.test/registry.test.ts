import { describe, expect, it } from 'vitest'
import {
  fileExtension,
  resolveViewer,
  typeFamilyForFile,
  viewerKindForFile,
} from '@/viewers/registry'

describe('fileExtension', () => {
  it('常规扩展名', () => {
    expect(fileExtension('a.log')).toBe('log')
    expect(fileExtension('a.b.c.MD')).toBe('md')
  })

  it('无扩展名 / 点开头 / 尾点', () => {
    expect(fileExtension('Makefile')).toBe('')
    expect(fileExtension('.gitignore')).toBe('')
    expect(fileExtension('name.')).toBe('')
  })
})

describe('viewerKindForFile 静态路由', () => {
  it('markdown 系', () => {
    expect(viewerKindForFile('README.md')).toBe('markdown')
    expect(viewerKindForFile('notes.markdown')).toBe('markdown')
    expect(viewerKindForFile('x.mdx')).toBe('markdown')
  })

  it('图片 / 媒体', () => {
    expect(viewerKindForFile('logo.png')).toBe('image')
    expect(viewerKindForFile('clip.mp4')).toBe('media')
    expect(viewerKindForFile('song.flac')).toBe('media')
  })

  it('未知扩展一律先按 text（交给会话探测裁决）', () => {
    expect(viewerKindForFile('data.dat')).toBe('text')
    expect(viewerKindForFile('app.exe')).toBe('text')
    expect(viewerKindForFile('Makefile')).toBe('text')
  })
})

describe('resolveViewer 运行时修正', () => {
  it('text + 二进制 → binary（hex 兜底）', () => {
    expect(resolveViewer('text', true)).toBe('binary')
  })

  it('其余不变', () => {
    expect(resolveViewer('text', false)).toBe('text')
    expect(resolveViewer('markdown', true)).toBe('markdown')
    expect(resolveViewer('image', false)).toBe('image')
  })
})

describe('typeFamilyForFile 首页筛选', () => {
  it('代码/文档/表格/图片/媒体/其它', () => {
    expect(typeFamilyForFile('main.ts')).toBe('code')
    expect(typeFamilyForFile('server.log')).toBe('code')
    expect(typeFamilyForFile('readme.md')).toBe('doc')
    expect(typeFamilyForFile('report.pdf')).toBe('doc')
    expect(typeFamilyForFile('data.csv')).toBe('sheet')
    expect(typeFamilyForFile('cat.jpg')).toBe('image')
    expect(typeFamilyForFile('mix.mp3')).toBe('media')
    expect(typeFamilyForFile('blob.bin')).toBe('other')
  })
})
