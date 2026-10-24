/**
 * tokenize 组合层（运行时单例）：wasm 装载 + 语法切换 + 主题 CSS 注入
 *
 * 代码区主题恒用 dark-plus（ADR-008：VS Code 主题只作用于代码区；
 * 浅色代码主题为 v1.5 项，dark-plus 在明暗两种外壳下均可读）
 */

import wasmUrl from 'vscode-oniguruma/release/onig.wasm?url'
import { TokenizerEngine } from './engine'
import { parseShikiTheme, themeToCss, type TokenTheme } from './theme'

let enginePromise: Promise<TokenizerEngine> | null = null
let themePromise: Promise<TokenTheme> | null = null

export function getTokenizerEngine(): Promise<TokenizerEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      const engine = new TokenizerEngine()
      await engine.init(await fetch(wasmUrl))
      return engine
    })()
  }
  return enginePromise
}

export function getCodeTheme(): Promise<TokenTheme> {
  if (!themePromise) {
    themePromise = (async () => {
      const mod = await import('@shikijs/themes/dark-plus')
      return parseShikiTheme(mod.default)
    })()
  }
  return themePromise
}

/** 把 token 颜色 class 注入 <style>（幂等；替代行内样式的动态样式表方案） */
export async function ensureThemeCss(): Promise<TokenTheme> {
  const theme = await getCodeTheme()
  if (!document.getElementById('oi-token-theme')) {
    const style = document.createElement('style')
    style.id = 'oi-token-theme'
    style.textContent = themeToCss(theme)
    document.head.appendChild(style)
  }
  return theme
}
