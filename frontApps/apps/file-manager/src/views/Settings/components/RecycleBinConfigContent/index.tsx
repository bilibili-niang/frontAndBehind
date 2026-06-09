import './index.scss'
import { defineComponent, ref, onMounted } from 'vue'
import { Button, message } from '@pkg/ui'
import { openDirectoryPicker } from '@/composables/useDirectoryPicker'
import { configApi, fileApi } from '@/api'

const STORAGE_KEY = 'recycle_bin_paths'

/**
 * 读取历史路径列表（兼容旧格式）
 */
function loadHistory(): string[][] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(item => Array.isArray(item))) {
        return parsed
      }
      // 旧格式：直接存字符串 → 转为 string[][]
      if (typeof parsed === 'string') {
        return [[parsed]]
      }
    }
  } catch (e) {
    console.error('[RecycleBinConfig] 读取历史失败:', e)
  }
  return []
}

/**
 * 保存历史路径列表
 */
function saveHistory(history: string[][]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
}

export default defineComponent({
  name: 'RecycleBinConfigContent',
  props: {
    modelValue: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const currentPath = ref(props.modelValue || '')
    const loading = ref(false)

    /** 当前生效的路径（有且仅有一个） */
    onMounted(async () => {
      loading.value = true
      // 优先从 localStorage 读取历史，取最后一条作为当前路径
      const history = loadHistory()
      if (history.length > 0) {
        const last = history[history.length - 1]
        const path = Array.isArray(last) ? String(last[last.length - 1] || '').trim() : ''
        if (path) {
          currentPath.value = path
          emit('update:modelValue', path)
          loading.value = false
          return
        }
      }
      // fallback：从后端数据库读取
      try {
        const res = await configApi.getRecycleBinConfig()
        if (res.success && res.data?.path) {
          currentPath.value = res.data.path
          emit('update:modelValue', res.data.path)
        }
      } catch (error) {
        console.error('[RecycleBinConfig] 加载配置失败:', error)
      } finally {
        loading.value = false
      }
    })

    /**
     * 打开选择器时，把所有历史路径作为初始回显传入
     * 单选模式：用户选择一个 → 和历史合并去重 → 保存历史 → 更新当前路径
     */
    const handlePickDirectory = async () => {
      try {
        const history = loadHistory()
        const result = await openDirectoryPicker({
          title: '选择垃圾桶目录',
          alertMessage: '选择一个目录作为垃圾桶，删除的文件将移动到该目录',
          multiple: false,
          loadRootDirectories: async () => {
            const res = await fileApi.getDirectoryTree('')
            return res?.data?.nodes || []
          },
          loadDirectoryChildren: async (parent: string) => {
            const res = await fileApi.getDirectoryTree(parent)
            return res?.data?.nodes || []
          },
          // 不传 storageKey，手动管理历史合并逻辑
          initialPaths: history
        })

        if (result.confirmed && result.paths.length > 0) {
          const selectedPath = result.paths[0]

          // 取出路径数组形式（string[]），与历史合并去重
          // 历史中每个元素的格式是 string[][]（层级数组），取最后一级为完整路径
          const selectedPathArray: string[] = [selectedPath]

          // 过滤掉已存在的相同路径，再追加新路径到末尾
          const filteredHistory = history.filter((pathArr) => {
            const fullPath = Array.isArray(pathArr) ? String(pathArr[pathArr.length - 1] || '').trim() : ''
            return fullPath !== selectedPath
          })
          const newHistory = [...filteredHistory, selectedPathArray]
          saveHistory(newHistory)

          // 更新当前生效路径
          currentPath.value = selectedPath
          emit('update:modelValue', selectedPath)

          // 保存到数据库
          await configApi.saveRecycleBinConfig(selectedPath)
          message.success('垃圾桶目录已保存')
        }
      } catch (error) {
        console.error('[RecycleBinConfig] 选择目录失败:', error)
        message.error('选择目录失败')
      }
    }

    return () => (
      <div class="recycle-bin-config-content">
        <div class="recycle-bin-config-row">
          <span
            class={[
              'recycle-bin-config-path',
              !currentPath.value && 'recycle-bin-config-path--empty'
            ]}
            onClick={handlePickDirectory}
          >
            {loading.value ? '加载中...' : (currentPath.value || '点击选择垃圾桶目录')}
          </span>
          <Button onClick={handlePickDirectory}>选择目录</Button>
        </div>
        <p class="recycle-bin-config-help">
          删除文件时会移动到该目录；文件列表搜索会自动排除该目录。
        </p>
      </div>
    )
  }
})
