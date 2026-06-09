import './index.scss'
import { defineComponent, ref, onMounted } from 'vue'
import { Alert, Cascader, Spin } from '@pkg/ui'
import { openDirectoryPicker } from '@/composables/useDirectoryPicker'
import { fileApi } from '@/api'

interface StartIndexDriveModalOptions {
  /** 确认后的回调 */
  onConfirm: (paths: string[]) => Promise<void>
}

/**
 * 开始索引驱动选择弹窗
 * 打开目录选择器，选择后调用 onConfirm
 */
export async function openStartIndexDriveModal(options: StartIndexDriveModalOptions): Promise<void> {
  const { onConfirm } = options

  const result = await openDirectoryPicker({
    title: '选择要扫描的目录',
    alertMessage: '可多选目录，确认后将按所选目录开始索引',
    multiple: true,
    storageKey: 'file-manager-index-paths',
    loadRootDirectories: async () => {
      const res = await fileApi.getDirectoryTree('')
      return res?.data?.nodes || []
    },
    loadDirectoryChildren: async (parent: string) => {
      const res = await fileApi.getDirectoryTree(parent)
      return res?.data?.nodes || []
    }
  })

  if (result.confirmed && result.paths.length > 0) {
    await onConfirm(result.paths)
  }
}
