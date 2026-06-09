import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { isElectron } from '@/utils/env'
import { getThemeMode, setThemeMode } from '@pkg/utils'

export type ThemeType = 'light' | 'dark' | 'auto'

export interface ThemeConfig {
  theme: ThemeType
}

const DEFAULT_THEME: ThemeType = 'light'

const getInitialTheme = (): ThemeType => {
  try {
    const domTheme = getThemeMode()
    const legacySaved = localStorage.getItem('app-theme')
    return (domTheme as ThemeType) || (legacySaved as ThemeType) || DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

export const useThemeStore = defineStore('theme', () => {
  const currentTheme = ref<ThemeType>(getInitialTheme())

  const isDark = computed(() => {
    if (currentTheme.value === 'auto') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    return currentTheme.value === 'dark'
  })

  const themeIcon = computed(() => {
    switch (currentTheme.value) {
      case 'light':
        return 'sun'
      case 'dark':
        return 'moon'
      case 'auto':
        return 'auto'
      default:
        return 'sun'
    }
  })

  const themeName = computed(() => {
    switch (currentTheme.value) {
      case 'light':
        return '浅色模式'
      case 'dark':
        return '深色模式'
      case 'auto':
        return '跟随系统'
      default:
        return '浅色模式'
    }
  })

  async function loadTheme() {
    try {
      const electronEnv = isElectron()
      if (electronEnv) {
        const config = await window.electronAPI.loadConfig()
        if (config?.theme) {
          currentTheme.value = config.theme
        }
      } else {
        const domTheme = getThemeMode()
        const legacySaved = localStorage.getItem('app-theme')
        currentTheme.value = (domTheme as ThemeType) || (legacySaved as ThemeType) || DEFAULT_THEME
      }
    } catch (error) {
      console.error('[ThemeStore] Failed to load theme:', error)
      const domTheme = getThemeMode()
      if (domTheme) {
        currentTheme.value = domTheme as ThemeType
      }
    }
  }

  async function setTheme(theme: ThemeType) {
    currentTheme.value = theme
    try {
      setThemeMode(theme === 'auto' ? 'light' : theme)
      const electronEnv = isElectron()
      if (electronEnv) {
        const config = await window.electronAPI.loadConfig()
        config.theme = theme
        await window.electronAPI.saveConfig(config)
      }
      localStorage.removeItem('app-theme')
    } catch (error) {
      console.error('[ThemeStore] Failed to save theme:', error)
    }
  }

  async function toggleTheme() {
    const nextTheme = currentTheme.value === 'light' ? 'dark' : 'light'
    await setTheme(nextTheme)
  }

  return {
    currentTheme,
    isDark,
    themeIcon,
    themeName,
    loadTheme,
    setTheme,
    toggleTheme
  }
})
