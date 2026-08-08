import '@pkg/styles/src/normalized.css'
import '@pkg/styles/src/base.scss'
import '@pkg/styles/src/theme.scss'
import '@pkg/styles/src/cursor/index.scss'
import '@pkg/styles/src/icon-park.js'
import '@pkg/styles/src/variables/scroller.scss'
import '@pkg/styles/src/atomic/text.scss'
import '@pkg/styles/src/atomic/layout.scss'
import '@pkg/styles/src/atomic/border-radius.scss'

import { initTheme } from '@pkg/utils'

export async function initGlobalStyles() {
  initTheme()
}
