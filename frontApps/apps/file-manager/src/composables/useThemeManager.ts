import { watch } from 'vue'
import { useThemeStore } from '@/stores/theme'
import { setThemeMode } from '@pkg/utils'

export function useThemeManager() {
  const themeStore = useThemeStore()

  function applyTheme() {
    const themeName = themeStore.isDark ? 'dark' : 'light'
    setThemeMode(themeName)
    document.documentElement.setAttribute('theme', themeName)
    document.body.setAttribute('theme', themeName)
    if (themeName === 'dark') {
      document.body.classList.add('dark')
      document.body.classList.remove('light')
    } else {
      document.body.classList.add('light')
      document.body.classList.remove('dark')
    }
  }

  async function initTheme() {
    await themeStore.loadTheme()
    applyTheme()
  }

  watch(() => themeStore.isDark, applyTheme)

  return {
    themeStore,
    applyTheme,
    initTheme
  }
}

/**
 * 响应式断点（与 Ant Design 保持一致）
 */
export const BREAKPOINTS = {
  xs: 480,
  sm: 576,
  md: 768,
  lg: 992,
  xl: 1200,
  xxl: 1600
}
