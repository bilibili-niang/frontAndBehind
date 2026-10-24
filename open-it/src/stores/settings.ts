/**
 * 设置（产品需求 §3.6：明暗主题/字体/字号/换行/MD 解析器）
 * 持久化 localStorage，单一实现。
 */

import { defineStore } from 'pinia'

const STORAGE_KEY = 'openit.settings.v1'

export type ThemeMode = 'system' | 'light' | 'dark'
export type MarkdownParserId = 'markdown-it' | 'marked'
export type CodeFontId = 'jetbrains' | 'system'

export interface SettingsState {
  theme: ThemeMode
  /** 代码区字号 px */
  fontSize: number
  fontFamily: CodeFontId
  lineWrap: boolean
  markdownParser: MarkdownParserId
}

const DEFAULTS: SettingsState = {
  theme: 'system',
  fontSize: 13,
  fontFamily: 'jetbrains',
  lineWrap: false,
  markdownParser: 'markdown-it',
}

function clampFontSize(n: unknown): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : DEFAULTS.fontSize
  return Math.min(28, Math.max(10, v))
}

export const useSettingsStore = defineStore('settings', {
  state: (): SettingsState => ({ ...DEFAULTS }),

  actions: {
    load(): void {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<SettingsState>
      this.theme = parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : DEFAULTS.theme
      this.fontSize = clampFontSize(parsed.fontSize)
      this.fontFamily = parsed.fontFamily === 'system' ? 'system' : DEFAULTS.fontFamily
      this.lineWrap = typeof parsed.lineWrap === 'boolean' ? parsed.lineWrap : DEFAULTS.lineWrap
      this.markdownParser =
        parsed.markdownParser === 'marked' ? 'marked' : DEFAULTS.markdownParser
    },

    persist(): void {
      const s: SettingsState = {
        theme: this.theme,
        fontSize: this.fontSize,
        fontFamily: this.fontFamily,
        lineWrap: this.lineWrap,
        markdownParser: this.markdownParser,
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    },

    setTheme(theme: ThemeMode): void {
      this.theme = theme
      this.persist()
    },

    setFontSize(size: number): void {
      this.fontSize = clampFontSize(size)
      this.persist()
    },

    setFontFamily(family: CodeFontId): void {
      this.fontFamily = family
      this.persist()
    },

    toggleLineWrap(): void {
      this.lineWrap = !this.lineWrap
      this.persist()
    },

    setMarkdownParser(id: MarkdownParserId): void {
      this.markdownParser = id
      this.persist()
    },
  },
})
