import { theme } from '@pkg/ui'
import type { ThemeConfig } from '@pkg/ui'

/**
 * Ant Design Vue 全局配置
 */
export function setupAntd() {
  const config: ThemeConfig = {
    token: {
      // 主色调
      colorPrimary: '#1976d2',
      // 圆角
      borderRadius: 4,
      // 成功色
      colorSuccess: '#4caf50',
      // 警告色
      colorWarning: '#fb8c00',
      // 错误色
      colorError: '#ff5252',
      // 信息色
      colorInfo: '#2196f3',
      // 字体
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
      // 字号基础
      fontSize: 14,
    },
    components: {
      Button: {
        borderRadius: 4,
      },
      Card: {
        borderRadius: 8,
      },
      Modal: {
        borderRadius: 8,
      },
    },
  }

  return {
    config,
    theme,
  }
}

export default setupAntd
