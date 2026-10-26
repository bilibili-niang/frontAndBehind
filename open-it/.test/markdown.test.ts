import { describe, expect, it } from 'vitest'
import { getMarkdownRenderer, listMarkdownRenderers } from '@/viewers/markdown/renderer'
import { sanitizeHtml } from '@/viewers/markdown/sanitize'

describe('sanitizeHtml 消毒层', () => {
  it('移除 script 与事件处理器（XSS 防线）', () => {
    const out = sanitizeHtml('<p onclick="alert(1)">hi</p><script>alert(1)</script>')
    expect(out).not.toContain('script')
    expect(out).not.toContain('onclick')
    expect(out).toContain('hi')
  })

  it('禁 iframe / form / style / 内联 style 属性', () => {
    const out = sanitizeHtml(
      '<iframe src="https://evil"></iframe><form action="/x"></form><div style="position:fixed">x</div>',
    )
    expect(out).not.toContain('iframe')
    expect(out).not.toContain('form')
    expect(out).not.toContain('style=')
  })

  it('javascript: 链接被清除', () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">click</a>')
    expect(out).not.toContain('javascript:')
  })

  it('正常 HTML 保留', () => {
    const out = sanitizeHtml('<h1>标题</h1><p>正文 <strong>加粗</strong></p>')
    expect(out).toContain('<h1>标题</h1>')
    expect(out).toContain('<strong>加粗</strong>')
  })
})

describe('Markdown 渲染器（ADR-006）', () => {
  it('注册表：内置 markdown-it / marked，未知 id 抛错', () => {
    const list = listMarkdownRenderers().map((r) => r.id)
    expect(list).toContain('markdown-it')
    expect(list).toContain('marked')
    expect(() => getMarkdownRenderer('unified' as never)).toThrow()
  })

  for (const id of ['markdown-it', 'marked'] as const) {
    describe(`renderer: ${id}`, () => {
      const r = getMarkdownRenderer(id)

      it('基础块级语法', () => {
        const html = r.render('# 标题\n\n- 甲\n- 乙\n\n`code` **bold**')
        expect(html).toContain('<h1>标题</h1>')
        expect(html).toContain('<li>甲</li>')
        expect(html).toContain('<strong>bold</strong>')
      })

      it('内嵌 HTML 过 DOMPurify（script 不存活）', () => {
        const html = r.render('正文\n\n<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">')
        expect(html).not.toContain('<script')
        expect(html).not.toContain('onerror')
      })

      it('输出为字符串（同步契约）', () => {
        expect(typeof r.render('x')).toBe('string')
      })
    })
  }
})
