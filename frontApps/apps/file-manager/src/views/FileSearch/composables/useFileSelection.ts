import { ref } from 'vue'
import type { FileItem } from '../types'

export function useFileSelection() {
  const multiSelectEnabled = ref(false)
  const selectedRowKeys = ref<string[]>([])
  const selectedRows = ref<FileItem[]>([])

  function clearSelection() {
    selectedRowKeys.value = []
    selectedRows.value = []
  }

  function handleMultipleSelect(payload: any): void {
    if (payload === 'over') return

    if (Array.isArray(payload)) {
      const pagePaths = payload.map((item: FileItem) => item.path).filter(Boolean)
      const currentSet = new Set(selectedRowKeys.value)
      const allSelected = pagePaths.length > 0 && pagePaths.every((p) => currentSet.has(p))
      if (allSelected) {
        selectedRowKeys.value = selectedRowKeys.value.filter((p) => !pagePaths.includes(p))
        selectedRows.value = selectedRows.value.filter((item) => !pagePaths.includes(item.path))
      } else {
        const rowMap = new Map(selectedRows.value.map((item) => [item.path, item] as const))
        payload.forEach((item: FileItem) => rowMap.set(item.path, item))
        selectedRowKeys.value = Array.from(new Set([...selectedRowKeys.value, ...pagePaths]))
        selectedRows.value = Array.from(rowMap.values())
      }
      return
    }

    if (payload?.record?.path == null) return
    const filePath = payload.record.path
    const exists = selectedRowKeys.value.includes(filePath)
    if (exists) {
      selectedRowKeys.value = selectedRowKeys.value.filter((p) => p !== filePath)
      selectedRows.value = selectedRows.value.filter((item) => item.path !== filePath)
      return
    }
    selectedRowKeys.value = [...selectedRowKeys.value, filePath]
    if (payload.record) selectedRows.value = [...selectedRows.value, payload.record as FileItem]
  }

  function toggleGridItemSelect(file: FileItem, event?: MouseEvent): void {
    if (!multiSelectEnabled.value) return
    event?.preventDefault()
    event?.stopPropagation()
    const filePath = file.path
    if (!filePath) return
    const exists = selectedRowKeys.value.includes(filePath)
    if (exists) {
      selectedRowKeys.value = selectedRowKeys.value.filter((p) => p !== filePath)
      selectedRows.value = selectedRows.value.filter((item) => item.path !== filePath)
      return
    }
    selectedRowKeys.value = [...selectedRowKeys.value, filePath]
    selectedRows.value = [...selectedRows.value, file]
  }

  function toggleMultiSelect() {
    multiSelectEnabled.value = !multiSelectEnabled.value
    if (!multiSelectEnabled.value) clearSelection()
  }

  return {
    multiSelectEnabled,
    selectedRowKeys,
    selectedRows,
    clearSelection,
    toggleMultiSelect,
    handleMultipleSelect,
    toggleGridItemSelect
  }
}
