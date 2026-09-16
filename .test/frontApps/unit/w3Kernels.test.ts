import { describe, expect, it } from 'vitest'
import {
  amountToChineseWords,
  simplifiedToTraditional,
  toMartian,
  traditionalToSimplified
} from '~admin/views/tools/utils/chineseText'
import { markdownToHtml } from '~admin/views/tools/utils/markdownRender'
import {
  analyzeText,
  binaryToText,
  convertCase,
  decodeSafelink,
  escapeHtmlEntities,
  maskSensitiveText,
  normalizeEmails,
  obfuscateWithZeroWidth,
  textToBinary,
  textToNato,
  textToUnicodeEscape,
  toNumeronym,
  unicodeEscapeToText,
  unescapeHtmlEntities
} from '~admin/views/tools/utils/textTransform'
import { renderAsciiArt } from '~admin/views/tools/utils/asciiFont'

describe('金额大写（央行规范）', () => {
  it('基础：12345.67', () => {
    expect(amountToChineseWords('12345.67')).toBe('壹万贰仟叁佰肆拾伍元陆角柒分')
  })
  it('整元：100', () => {
    expect(amountToChineseWords('100')).toBe('壹佰元整')
  })
  it('零头：1005.05', () => {
    expect(amountToChineseWords('1005.05')).toBe('壹仟零伍元零伍分')
  })
  it('角无分：3.2', () => {
    expect(amountToChineseWords('3.2')).toBe('叁元贰角整')
  })
  it('零元：0', () => {
    expect(amountToChineseWords('0')).toBe('零元整')
  })
  it('万位零：100000000', () => {
    expect(amountToChineseWords('100000000')).toBe('壹亿元整')
  })
  it('非法输入抛错', () => {
    expect(() => amountToChineseWords('abc')).toThrow()
    expect(() => amountToChineseWords('-1')).toThrow()
  })
})

describe('中文转换', () => {
  it('火星文：我 → 莪', () => {
    expect(toMartian('我')).toBe('莪')
    expect(toMartian('什么')).toBe('什庅')
  })
  it('简→繁：人民币汇率', () => {
    expect(simplifiedToTraditional('人民币')).toBe('人民幣')
    expect(simplifiedToTraditional('开发')).toBe('開發')
  })
  it('繁→简 往返', () => {
    const s = '货币银行体系'
    expect(traditionalToSimplified(simplifiedToTraditional(s))).toBe(s)
  })
})

describe('Markdown 渲染', () => {
  it('标题与段落', () => {
    const html = markdownToHtml('# 标题\n\n正文 **粗体**')
    expect(html).toContain('<h1>标题</h1>')
    expect(html).toContain('<strong>粗体</strong>')
  })
  it('HTML 转义（防注入）', () => {
    const html = markdownToHtml('<script>alert(1)</script>')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })
  it('列表与代码块', () => {
    const html = markdownToHtml('- 甲\n- 乙\n\n```\ncode\n```')
    expect(html).toContain('<ul><li>甲</li><li>乙</li></ul>')
    expect(html).toContain('<pre><code>code</code></pre>')
  })
  it('表格', () => {
    const html = markdownToHtml('| a | b |\n| --- | --- |\n| 1 | 2 |')
    expect(html).toContain('<table>')
    expect(html).toContain('<th>a</th>')
    expect(html).toContain('<td>2</td>')
  })
  it('链接', () => {
    const html = markdownToHtml('[站](https://example.com)')
    expect(html).toContain('<a href="https://example.com"')
  })
})

describe('W3 文本函数', () => {
  it('命名风格转换', () => {
    expect(convertCase('hello world', 'camel')).toBe('helloWorld')
    expect(convertCase('helloWorld', 'snake')).toBe('hello_world')
    expect(convertCase('hello-world', 'pascal')).toBe('HelloWorld')
    expect(convertCase('hello world', 'constant')).toBe('HELLO_WORLD')
  })
  it('二进制往返（中文按 UTF-8）', () => {
    expect(binaryToText(textToBinary('Hi 攒'))).toBe('Hi 攒')
  })
  it('Unicode 转义往返', () => {
    expect(unicodeEscapeToText(textToUnicodeEscape('攒点'))).toBe('攒点')
  })
  it('NATO', () => {
    expect(textToNato('ab')).toBe('Alfa Bravo')
    expect(textToNato('3')).toBe('Three')
  })
  it('缩写：internationalization → i18n', () => {
    expect(toNumeronym('internationalization')).toBe('i18n')
    expect(toNumeronym('ab')).toBe('ab')
  })
  it('零宽混淆与清除', () => {
    const obfuscated = obfuscateWithZeroWidth('abc', 1)
    expect(obfuscated.length).toBeGreaterThan(3)
    expect(obfuscated.replace(/[​]/g, '')).toBe('abc')
  })
  it('文本统计', () => {
    const s = analyzeText('攒点工具 zandian\n第二行')
    expect(s.cjkCharacters).toBe(7) // 攒点工具第二行
    expect(s.lines).toBe(2)
  })
  it('HTML 实体往返', () => {
    expect(unescapeHtmlEntities(escapeHtmlEntities('<a href="x">&\'</a>'))).toBe('<a href="x">&\'</a>')
    expect(unescapeHtmlEntities('&#x4e2d;')).toBe('中')
    expect(unescapeHtmlEntities('&nbsp;')).toBe(' ')
  })
  it('邮箱整理', () => {
    const r = normalizeEmails('A@x.com, a@x.com; not-an-email', { toLowerCase: true, dedupe: true, sort: false })
    expect(r.emails).toEqual(['a@x.com'])
    expect(r.invalid).toEqual(['not-an-email'])
  })
  it('脱敏', () => {
    const out = maskSensitiveText('手机13812345678', { phone: true, idCard: false, email: false, bankCard: false })
    expect(out).toBe('手机138****5678')
    const email = maskSensitiveText('zhangsan@example.com', { phone: false, idCard: false, email: true, bankCard: false })
    expect(email).toBe('z***@example.com')
  })
  it('SafeLink 还原', () => {
    const safelink = 'https://prot.example.com/?url=' + encodeURIComponent('https://real.example.com/page')
    expect(decodeSafelink(safelink)).toBe('https://real.example.com/page')
    expect(decodeSafelink('https://plain.example.com')).toBe('https://plain.example.com')
  })
  it('ASCII 艺术字', () => {
    const art = renderAsciiArt('A')
    expect(art.split('\n')).toHaveLength(5)
    expect(art).toContain('#####')
  })
})
