import { describe, expect, it } from 'vitest'
import { fileExtension, resolveViewer, typeFamilyForFile, viewerKindForFile } from '@/viewers/registry'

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

  it('三维模型：glb/gltf/stl/obj 走 model，封闭 3D 格式 hex 兜底', () => {
    for (const name of ['part.glb', 'scene.gltf', 'print.stl', 'mesh.obj']) {
      expect(viewerKindForFile(name)).toBe('model')
    }
    for (const name of ['rig.fbx', 'art.blend', 'cad.step', 'cloud.ply', 'usdz.pkg.usdz']) {
      expect(viewerKindForFile(name)).toBe('binary')
    }
  })

  it('未知扩展仍按 text（交给会话探测裁决）；已知二进制归 binary', () => {
    expect(viewerKindForFile('Makefile')).toBe('text')
    expect(viewerKindForFile('data.weird')).toBe('text')
    expect(viewerKindForFile('data.dat')).toBe('binary')
    expect(viewerKindForFile('app.exe')).toBe('binary')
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

describe('已知二进制格式静态兜底（PDF 乱码事故回归）', () => {
  it('老doc/压缩包/字体 路由 binary（hex 兜底，不乱码渲染）', () => {
    for (const name of ['b.doc', 'd.pptx', 'e.zip', 'f.ttf', 'g.exe']) {
      expect(viewerKindForFile(name)).toBe('binary')
    }
  })

  it('容器格式专属 viewer（sheet/word/xmind/pdf）', () => {
    expect(viewerKindForFile('a.xlsx')).toBe('sheet')
    expect(viewerKindForFile('b.xls')).toBe('sheet')
    expect(viewerKindForFile('c.XLSX')).toBe('sheet')
    expect(viewerKindForFile('a.docx')).toBe('word')
    expect(viewerKindForFile('b.xmind')).toBe('xmind')
    expect(viewerKindForFile('c.pdf')).toBe('pdf')
  })

  it('sheet 类型不被运行时修正改道（容器格式，前端解析）', () => {
    expect(resolveViewer('sheet', true)).toBe('sheet')
    expect(resolveViewer('sheet', false)).toBe('sheet')
  })

  it('文本族不受影响', () => {
    expect(viewerKindForFile('a.txt')).toBe('text')
    expect(viewerKindForFile('a.md')).toBe('markdown')
    expect(viewerKindForFile('a.csv')).toBe('csv')
  })
})
