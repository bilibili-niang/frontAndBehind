// 全局样式统一走 @pkg/styles 聚合入口（normalized/theme/base/cursor/icon-park/scroller/atomic 全量）
import '@pkg/styles'

import { initTheme } from '@pkg/utils'

export async function initGlobalStyles() {
  initTheme()
}
