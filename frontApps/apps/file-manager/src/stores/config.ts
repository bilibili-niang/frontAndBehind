import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface Config {
  mysql: {
    host: string
    port: number
    username: string
    password: string
    database: string
  }
  indexing: {
    excludeC: boolean
    excludeNodeModules: boolean
    lastIndexed: string | null
    schedule: string
  }
  paths?: {
    recycleBinPath?: string
  }
}

export const useConfigStore = defineStore('config', () => {
  const config = ref<Config | null>(null)
  const hasConfig = computed(() => config.value !== null)

  async function loadConfig() {
    try {
      // 浏览器模式下可能没有 electronAPI，这不是异常场景，直接跳过即可
      if (!window.electronAPI?.loadConfig) return
      config.value = await window.electronAPI.loadConfig()
    } catch (error) {
      // 保留错误输出，但避免刷屏：这里的错误通常意味着 Electron 主进程未就绪或配置文件损坏
      console.error('Failed to load config:', error)
    }
  }

  async function saveConfig(newConfig: Config) {
    try {
      await window.electronAPI.saveConfig(newConfig)
      config.value = newConfig
    } catch (error) {
      console.error('Failed to save config:', error)
      throw error
    }
  }

  async function testConnection(newConfig: Config) {
    try {
      await window.electronAPI.testDatabaseConnection(newConfig)
      return true
    } catch (error) {
      console.error('Connection test failed:', error)
      throw error
    }
  }

  return {
    config,
    hasConfig,
    loadConfig,
    saveConfig,
    testConnection
  }
})
