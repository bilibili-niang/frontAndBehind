import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DEFAULT_TAB, TAB_ALIASES } from '@/config/tabs'
import { isElectron } from '@/utils/env'

export function useTabManager() {
  const route = useRoute()
  const router = useRouter()
  const activeTab = ref(DEFAULT_TAB)

  const normalizeTab = (tab: string) => TAB_ALIASES[tab] || tab || DEFAULT_TAB

  const syncTabFromRoute = () => {
    const path = route.path || DEFAULT_TAB
    activeTab.value = normalizeTab(path === '/' ? DEFAULT_TAB : path)
  }

  async function loadSavedTab() {
    try {
      const electronEnv = isElectron()
      if (electronEnv) {
        const config = await window.electronAPI.loadConfig()
        if (config.activeTab) {
          activeTab.value = normalizeTab(config.activeTab)
          return
        }
      }

      const savedTab = localStorage.getItem('active-tab')
      if (savedTab) {
        const nextTab = normalizeTab(savedTab)
        activeTab.value = nextTab
        if (route.path !== nextTab) {
          await router.replace(nextTab)
        }
        return
      }

      syncTabFromRoute()
    } catch (error) {
      console.error('Failed to load saved tab:', error)
    }
  }

  async function saveActiveTab(tab: string) {
    try {
      const electronEnv = isElectron()
      if (electronEnv) {
        const config = await window.electronAPI.loadConfig()
        config.activeTab = tab
        await window.electronAPI.saveConfig(config)
      }
      localStorage.setItem('active-tab', tab)
    } catch (error) {
      console.error('Failed to save active tab:', error)
    }
  }

  const navigateTab = async (tab: string) => {
    const nextPath = normalizeTab(tab === '/' ? DEFAULT_TAB : tab)
    if (route.path !== nextPath) {
      await router.push(nextPath)
    }
  }

  watch(activeTab, (newTab) => {
    saveActiveTab(newTab)
    void navigateTab(newTab)
  })

  watch(
    () => route.path,
    () => {
      syncTabFromRoute()
    }
  )

  return {
    activeTab,
    loadSavedTab,
    saveActiveTab
  }
}
