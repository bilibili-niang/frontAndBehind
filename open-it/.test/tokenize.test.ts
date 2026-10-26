import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { TokenizerEngine } from '@/viewers/text/tokenize/engine'
import { colorClassId, colorForScope, parseShikiTheme } from '@/viewers/text/tokenize/theme'
import darkPlusJson from '@shikijs/themes/dark-plus'

/** 真实 oniguruma wasm（端到端：引擎 + 语法 + wasm 全真家伙） */
const wasmPath = resolve(process.cwd(), 'node_modules/vscode-oniguruma/release/onig.wasm')

/** 构造 700 行文本：行 0 开块注释，行 698 闭合，中间全部在注释内 */
function buildCommentFile(): string[] {
  const lines: string[] = ['/* block comment open']
  for (let i = 1; i < 698; i += 1) {
    lines.push(`comment body line ${i}`)
  }
  lines.push('block comment close */') // 行 698
  lines.push('const after = 1') // 行 699
  return lines
}

describe('TokenizerEngine（M2：增量 + 检查点续跑）', () => {
  let engine: TokenizerEngine

  beforeAll(async () => {
    engine = new TokenizerEngine()
    await engine.init(readFileSync(wasmPath))
  })

  it('setGrammar：typescript 可载，未知语言返回 false', async () => {
    expect(await engine.setGrammar('typescript')).toBe(true)
    const bogus = new TokenizerEngine()
    await bogus.init(readFileSync(wasmPath))
    expect(await bogus.setGrammar('not-a-lang')).toBe(false)
  })

  it('顺序 tokenize：代码与字符串有语法 token', async () => {
    expect(await engine.setGrammar('typescript')).toBe(true)
    const lines = ['const a = 1', 'const s = "hello"', '']
    const out = await engine.tokenizeRange(0, lines, async () => [])
    expect(out).toHaveLength(3)
    expect(out[0].lineNo).toBe(0)
    // "const" 应命中 keyword 控制类 scope
    const firstTokScopes = JSON.stringify(out[0].tokens.map((t) => t.scopes))
    expect(firstTokScopes).toContain('keyword')
    // 字符串行应有 string scope
    const strScopes = JSON.stringify(out[1].tokens.map((t) => t.scopes))
    expect(strScopes).toContain('string')
  })

  it('跨行块注释：中间行 scope 持续携带 comment（ruleStack 传递）', async () => {
    const lines = buildCommentFile()
    const out = await engine.tokenizeRange(0, lines, async () => [])
    // 行 1~697 在注释内
    for (const lineNo of [1, 300, 697]) {
      const scopes = JSON.stringify(out[lineNo].tokens.map((t) => t.scopes))
      expect(scopes).toContain('comment')
    }
    // 行 699（注释外代码）不应在 comment 内
    const afterScopes = JSON.stringify(out[699].tokens.map((t) => t.scopes))
    expect(afterScopes).not.toContain('comment.block')
  })

  it('跳转预热：新起点从检查点续跑（fetchText 注入前置文本），与顺序结果一致', async () => {
    const lines = buildCommentFile()
    // 先顺序跑 0..499，建立检查点（行 499 结束）
    await engine.tokenizeRange(0, lines.slice(0, 500), async () => [])
    // 直接跳 700（注释内）：lineEnd(699) miss → 检查点 499 → 预热 500..699
    const fetchText = async (start: number, count: number) => lines.slice(start, start + count)
    const out = await engine.tokenizeRange(700, [lines[700] ?? 'const tail = 2'], fetchText)
    const scopes = JSON.stringify(out[0].tokens.map((t) => t.scopes))
    // 行 700 已出注释（698 闭合）→ 无 comment.block；有代码 token
    expect(scopes).not.toContain('comment.block')
    expect(scopes).toContain('source.ts')
  })

  it('跳转预热：注释区中部跳入仍正确着色', async () => {
    const lines = buildCommentFile()
    // 新顺序跑 0..500 建立检查点，然后跳 600（注释深处）
    await engine.tokenizeRange(0, lines.slice(0, 500), async () => [])
    const fetchText = async (start: number, count: number) => lines.slice(start, start + count)
    const out = await engine.tokenizeRange(600, [lines[600]], fetchText)
    const scopes = JSON.stringify(out[0].tokens.map((t) => t.scopes))
    expect(scopes).toContain('comment')
  })

  it('超预热上限：初始栈直跑（降级路径发生，着色可能偏差但不崩）', async () => {
    const lines = buildCommentFile()
    await engine.tokenizeRange(0, lines.slice(0, 500), async () => [])
    // 跳到 2000：距检查点 499 差 1500 行 > WARM_MAX_LINES(1000) → 初始栈直跑
    const fetchText = async () => {
      throw new Error('不应触发预热取文本')
    }
    const out = await engine.tokenizeRange(2000, ['const x = 1'], fetchText)
    expect(out).toHaveLength(1)
    expect(out[0].tokens.length).toBeGreaterThan(0)
  })
})

describe('主题解析与着色映射（M2：dark-plus 真实资产）', () => {
  const theme = parseShikiTheme(darkPlusJson)

  it('主题基础字段', () => {
    expect(theme.name.toLowerCase()).toContain('dark')
    expect(theme.background).toMatch(/^#/)
    expect(theme.rules.length).toBeGreaterThan(10)
  })

  it('精确 scope 命中：comment', () => {
    const color = colorForScope(theme, ['comment.line', 'comment', 'source.ts'])
    expect(color).toBeTruthy()
    expect(color?.toLowerCase()).toBe(
      darkPlusJson
        .tokenColors!.find((r) => {
          const scopes = Array.isArray(r.scope) ? r.scope : [r.scope ?? '']
          return scopes.includes('comment')
        })!
        .settings!.foreground!.toLowerCase(),
    )
  })

  it('祖先截断：theme selector "string" 命中 token "string.quoted.double.ts"', () => {
    const color = colorForScope(theme, ['string.quoted.double.ts', 'string', 'source.ts'])
    expect(color).toBeTruthy()
  })

  it('无命中回落 null（调用方用默认前景）', () => {
    expect(colorForScope(theme, ['totally.unknown.scope'])).toBeNull()
  })

  it('colorClassId：同色同 id / 异色异 id / 稳定可复现', () => {
    expect(colorForScope(theme, ['comment']) ?? '').toBeTruthy()
    const a = colorClassId('#6A9955')
    const b = colorClassId('#6A9955')
    const c = colorClassId('#569CD6')
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(a).toMatch(/^tok-/)
  })
})
