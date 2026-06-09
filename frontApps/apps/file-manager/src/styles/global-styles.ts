import '@pkg/styles/src/normalized.css'
import './theme-core.scss'
import '@pkg/styles/src/base.scss'
import '@pkg/styles/src/cursor/index.scss'
import '@pkg/styles/src/icon-park.js'
import '@pkg/styles/src/variables/scroller.scss'
import '@pkg/styles/src/atomic/text.scss'
import '@pkg/styles/src/atomic/layout.scss'
import '@pkg/styles/src/atomic/border-radius.scss'

import { initTheme } from '@pkg/utils'

const EXTENDED_THEME_STYLE_KEY = 'file-manager-extended-theme-loaded'
let extendedThemeStylesPromise: Promise<unknown> | null = null

export function ensureExtendedThemeStyles(primaryColor?: string) {
  const color = primaryColor || localStorage.getItem('ice-theme-primary-color') || 'blue'

  if (!color || color === 'blue') {
    return Promise.resolve()
  }

  if ((window as Window & { [EXTENDED_THEME_STYLE_KEY]?: boolean })[EXTENDED_THEME_STYLE_KEY]) {
    return Promise.resolve()
  }

  if (!extendedThemeStylesPromise) {
    extendedThemeStylesPromise = import('@pkg/styles/src/theme.scss').then((mod) => {
      ;(window as Window & { [EXTENDED_THEME_STYLE_KEY]?: boolean })[EXTENDED_THEME_STYLE_KEY] = true
      return mod
    })
  }

  return extendedThemeStylesPromise
}

export async function initGlobalStyles() {
  initTheme()
  await ensureExtendedThemeStyles()
}
