/**
 * 垃圾桶配置管理 Composable
 * 统一处理垃圾桶目录的获取、弹窗、选择和保存
 */
import { ref } from 'vue'
import { message } from '@pkg/ui'
import { openDirectoryPicker } from './useDirectoryPicker'
import { configApi, fileApi } from '@/api'

interface RecycleBinConfigOptions {
  /** 是否在选择后立即保存到数据库，默认 true */
  autoSave?: boolean
}

interface RecycleBinConfigResult {
  /** 当前配置的垃圾桶路径（响应式） */
  currentPath: Ref<string>
  /** 打开配置弹窗 */
  openConfigModal: () => Promise<string | null>
  /** 选择目录（使用级联选择器） */
  pickDirectory: () => Promise<void>
  /** 保存配置到数据库 */
  saveToDatabase: (path: string) => Promise<void>
}

/**
 * 垃圾桶配置管理 Hook
 * @param options 配置选项
 * @returns 垃圾桶配置方法和状态
 */
export function useRecycleBinConfig(options: RecycleBinConfigOptions = {}): RecycleBinConfigResult {
  const {
    autoSave = true
  } = options

  /** 当前配置的垃圾桶路径 */
  const currentPath = ref('')

  /**
   * 加载当前垃圾桶配置
   */
  async function loadCurrentPath(): Promise<string> {
    try {
      // 优先从数据库获取持久化配置
      const res = await configApi.getRecycleBinConfig()
      if (res.success && res.data?.path) {
        currentPath.value = res.data.path
        return currentPath.value
      }
    } catch (error) {
      console.error('[useRecycleBinConfig] 加载垃圾桶配置失败:', error)
    }
    // 回退到 config store
    try {
      const loadedConfig = await configApi.loadConfig() as any
      const path = String(loadedConfig?.paths?.recycleBinPath || '').trim()
      currentPath.value = path
      return path
    } catch {
      currentPath.value = ''
      return ''
    }
  }

  /**
   * 保存配置到数据库
   */
  async function saveToDatabase(path: string): Promise<void> {
    try {
      await configApi.saveRecycleBinConfig(path)
    } catch (error) {
      console.error('[useRecycleBinConfig] 保存垃圾桶配置失败:', error)
      throw error
    }
  }

  /**
   * 打开配置弹窗（直接使用 openDirectoryPicker）
   */
  async function openConfigModal(): Promise<string | null> {
    const existingPath = await loadCurrentPath()

    // 如果已有配置，直接返回
    if (existingPath) {
      return existingPath
    }

    // 弹出目录选择器让用户选择
    const result = await openDirectoryPicker({
      title: '选择垃圾桶目录',
      alertMessage: '请选择一个目录作为垃圾桶，删除的文件将移动到该目录',
      multiple: false,
      storageKey: 'file-manager-recycle-bin-path',
      loadRootDirectories: async () => {
        const res = await fileApi.getDirectoryTree('')
        return res?.data?.nodes || []
      },
      loadDirectoryChildren: async (parent: string) => {
        const res = await fileApi.getDirectoryTree(parent)
        return res?.data?.nodes || []
      }
    })

    if (!result.confirmed || result.paths.length === 0) {
      return null
    }

    const selectedPath = result.paths[0]
    if (autoSave) {
      try {
        await saveToDatabase(selectedPath)
        currentPath.value = selectedPath
        message.success('垃圾桶目录已保存')
      } catch {
        // 保存失败但仍返回路径
      }
    }
    return selectedPath
  }

  return {
    currentPath,
    openConfigModal,
    pickDirectory: async () => {
      await loadCurrentPath()
    },
    saveToDatabase
  }
}
