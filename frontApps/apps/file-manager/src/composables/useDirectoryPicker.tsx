import { ref, reactive, defineComponent, type PropType } from 'vue'
import useModal from '@pkg/core/src/hooks/useModal'
import { Spin, Button, message } from '@pkg/ui'
import { Alert, Cascader } from 'ant-design-vue'
import './useDirectoryPicker.scss'

export interface DirectoryPickerOptions {
  title?: string
  alertMessage?: string
  multiple?: boolean
  loadRootDirectories: () => Promise<any[]>
  loadDirectoryChildren: (parent: string) => Promise<any[]>
  /** localStorage 存储键名，提供此值时会自动持久化和回显选择 */
  storageKey?: string
  /** 初始选中的路径数组（string[][]），用于外部管理回显历史，不依赖 storageKey */
  initialPaths?: string[][]
}

export interface DirectoryPickerResult {
  confirmed: boolean
  paths: string[]
}

// === 共享状态类型 ===
interface PickerSharedState {
  /** 当前选中的路径数组，每个元素是完整的层级路径 string[][]（如 [['C:', 'C:\\Users'], ['D:']]） */
  selectedPaths: string[][]
  /** 历史选择记录（从 localStorage 读取），用于快捷选择展示 */
  historyPaths: string[][]
  submitting: boolean
}

// === Content 组件（TSX） ===
// Vue 组件内部拥有完整的响应式上下文，loading / treeOptions 变化会正常触发重渲染
// 外部 state 通过 prop 传入，用于 Content 和 Footer 之间共享 selectedPaths
const DirectoryPickerContent = defineComponent({
  name: 'DirectoryPickerContent',
  props: {
    alertMessage: { type: String, required: true },
    multiple: { type: Boolean, default: false },
    loadRootDirectories: { type: Function as PropType<() => Promise<any[]>>, required: true },
    loadDirectoryChildren: { type: Function as PropType<(parent: string) => Promise<any[]>>, required: true },
    state: { type: Object as PropType<PickerSharedState>, required: true }
  },
  setup(props) {
    const loading = ref(true)
    const treeOptions = ref<any[]>([])
    const cascaderKey = ref(0)

    /** 递归加载已保存路径的所有父节点，确保 Cascader value 能匹配到 options */
    const loadParentPaths = async (options: any[], paths: string[][], level: number = 0) => {
      if (!options || options.length === 0 || paths.length === 0) return

      for (const pathArr of paths) {
        if (level >= pathArr.length - 1) continue

        const targetValue = pathArr[level]
        const found = options.find((opt: any) => opt.value === targetValue)

        if (found && !found.children && !found.loading && !found.isLeaf) {
          found.loading = true
          try {
            found.children = await props.loadDirectoryChildren(String(targetValue))
            await loadParentPaths(found.children, paths, level + 1)
          } catch (e) {
            console.error('[DirectoryPicker] 加载父路径失败:', e)
          } finally {
            found.loading = false
          }
        } else if (found && found.children) {
          await loadParentPaths(found.children, paths, level + 1)
        }
      }
    }

    const loadData = async () => {
      try {
        const nodes = await props.loadRootDirectories()
        console.log('[DirectoryPicker] 加载到目录:', nodes?.length, '项')
        treeOptions.value = nodes || []

        // 预加载已选路径的所有父节点，确保 Cascader value 可回显
        if (props.state.selectedPaths.length > 0) {
          await loadParentPaths(treeOptions.value, props.state.selectedPaths, 0)
        }

        // 数据加载完成后强制重渲染 Cascader，确保 value 与 options 匹配
        setTimeout(() => {
          cascaderKey.value++
        }, 50)
      } catch (err) {
        console.error('[DirectoryPicker] 加载目录失败:', err)
        message.error('获取目录失败')
      } finally {
        loading.value = false
      }
    }

    // 立即加载（组件挂载时执行）
    loadData()

    /** 点击历史记录标签，将路径加入当前选择 */
    const handleHistoryClick = (pathArr: string[]) => {
      const exists = props.state.selectedPaths.some(
        (p: string[]) => JSON.stringify(p) === JSON.stringify(pathArr)
      )
      if (!exists) {
        props.state.selectedPaths = [...props.state.selectedPaths, pathArr]
      }
    }

    /** 判断某条历史记录是否已在当前选择中 */
    const isHistorySelected = (pathArr: string[]) => {
      return props.state.selectedPaths.some(
        (p: string[]) => JSON.stringify(p) === JSON.stringify(pathArr)
      )
    }

    const handleChange = (valuePaths: any) => {
      // multiple=false 时 Cascader 传 string[]（层级路径，如 ['C:', 'C:\\trash']）
      // multiple=true 时 Cascader 传 string[][]（多选路径数组）
      let rawValues: any[]

      if (!props.multiple && Array.isArray(valuePaths)) {
        if (valuePaths.length === 0) {
          rawValues = []
        } else if (typeof valuePaths[0] === 'string') {
          // 单选模式：string[] 包装成 string[][] 统一处理
          rawValues = [valuePaths]
        } else {
          rawValues = valuePaths
        }
      } else {
        rawValues = Array.isArray(valuePaths) ? valuePaths : []
      }

      // 保留完整路径层级信息，用于 Cascader 的 value 回显
      props.state.selectedPaths = props.multiple
        ? rawValues.filter((p: any) => Array.isArray(p) && p.length > 0)
        : (rawValues[0] && Array.isArray(rawValues[0]) ? [rawValues[0]] : [])
    }

    const handleLoadData = async (selectedOptions: any[]) => {
      const targetOption = selectedOptions[selectedOptions.length - 1]
      targetOption.loading = true
      try {
        targetOption.children = await props.loadDirectoryChildren(String(targetOption.value || ''))
      } finally {
        targetOption.loading = false
      }
    }

    return () => (
      <div
        class="directory-picker-modal-content"
        style={{ minHeight: '120px', display: 'flex', flexDirection: 'column' }}
      >
        <Alert
          message={props.alertMessage}
          type="info"
          showIcon
          class="directory-picker-alert"
          style={{ marginBottom: '12px' }}
        />
        {loading.value
          ? (
            <div style={{ textAlign: 'center', padding: '32px 0' }}>
              <Spin size="default" />
            </div>
          )
          : treeOptions.value.length > 0
            ? (
              <>
                {/* 历史记录快捷选择 */}
                {props.state.historyPaths.length > 0 && (
                  <div class="directory-history-section">
                    <span class="directory-history-label">最近选择</span>
                    <div class="directory-history-list">
                      {props.state.historyPaths.map((pathArr: any, index: number) => {
                        const pathStr = Array.isArray(pathArr)
                          ? pathArr[pathArr.length - 1]
                          : String(pathArr)
                        const selected = isHistorySelected(pathArr)
                        return (
                          <span
                            key={`history-${index}`}
                            class={['directory-history-tag', { selected }]}
                            onClick={() => handleHistoryClick(pathArr)}
                          >
                            {pathStr}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
                <Cascader
                  key={cascaderKey}
                  class="directory-picker-cascader"
                  style={{ width: '100%' }}
                  dropdownStyle={{ minWidth: '560px' }}
                  value={JSON.parse(JSON.stringify(
                    props.multiple
                      ? props.state.selectedPaths
                      : (props.state.selectedPaths[0] || [])
                  ))}
                  options={treeOptions.value}
                  multiple={props.multiple}
                  loadData={handleLoadData}
                  changeOnSelect
                  placeholder={props.multiple ? '请选择目录（可多选）' : '请选择目录'}
                  onChange={handleChange}
                />
              </>
            )
          : (
            <div style={{ textAlign: 'center', color: '#999', padding: '24px 0' }}>
              未检测到可用目录
            </div>
          )}
      </div>
    )
  }
})

// localStorage 操作工具函数
function getStoredPaths(storageKey: string): string[][] {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored) {
      return JSON.parse(stored)
    }
  } catch (e) {
    console.error('[DirectoryPicker] 读取 localStorage 失败:', e)
  }
  return []
}

function setStoredPaths(storageKey: string, paths: string[][]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(paths))
  } catch (e) {
    console.error('[DirectoryPicker] 写入 localStorage 失败:', e)
  }
}

// === 主函数 ===
export async function openDirectoryPicker(options: DirectoryPickerOptions): Promise<DirectoryPickerResult> {
  const {
    title = '选择目录',
    alertMessage = '请选择目录',
    multiple = false,
    loadRootDirectories,
    loadDirectoryChildren,
    storageKey,
    initialPaths
  } = options

  // 从 localStorage 读取已保存的选择记录
  const savedPaths = storageKey
    ? getStoredPaths(storageKey)
    : (initialPaths || [])

  // 共享状态：selectedPaths 用于 Cascader 回显和确认提交，historyPaths 用于快捷选择展示
  const state = reactive<PickerSharedState>({
    selectedPaths: savedPaths,
    historyPaths: savedPaths,
    submitting: false
  })

  let modal: { close?: () => void } | null = null

  let _resolve: ((value: DirectoryPickerResult) => void) | null = null
  let resolved = false
  const resolveOnce = (value: DirectoryPickerResult) => {
    if (resolved || !_resolve) return
    resolved = true
    _resolve(value)
  }

  const renderFooter = () => (
    <div class="modal-actions">
      <Button onClick={() => {
        modal?.close?.()
        resolveOnce({ confirmed: false, paths: [] })
      }}>
        取消
      </Button>
      <Button
          type="primary"
          loading={state.submitting}
          disabled={state.selectedPaths.length === 0 || state.submitting}
          onClick={async () => {
            if (state.selectedPaths.length === 0) {
              message.warning('请至少选择一个目录')
              return
            }
            state.submitting = true
            try {
              // 如果提供了 storageKey，将选择保存到 localStorage
              if (storageKey) {
                setStoredPaths(storageKey, state.selectedPaths)
              }
              modal?.close?.()
              // 将完整路径数组转换为最后一级路径字符串
              const resultPaths = state.selectedPaths.map((pathArr: any) => {
                const arr = Array.isArray(pathArr) ? pathArr : []
                return String(arr[arr.length - 1] || '').trim()
              }).filter(Boolean)
              resolveOnce({ confirmed: true, paths: resultPaths })
            } catch (error) {
              message.error('选择目录失败：' + (error as Error).message)
            } finally {
              state.submitting = false
            }
          }}
        >
        确认
      </Button>
    </div>
  )

  return new Promise<DirectoryPickerResult>((resolve) => {
    _resolve = resolve
    modal = useModal({
      title,
      width: 620,
      content: (
        <DirectoryPickerContent
          alertMessage={alertMessage}
          multiple={multiple}
          loadRootDirectories={loadRootDirectories}
          loadDirectoryChildren={loadDirectoryChildren}
          state={state}
        />
      ),
      footer: renderFooter
    })
  })
}
