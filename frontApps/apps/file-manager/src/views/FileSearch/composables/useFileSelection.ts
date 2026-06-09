import { ref } from 'vue'
import type { FileItem } from '../types'

export function useFileSelection() {
  const multiSelectEnabled = ref(false)
  const selectedRowKeys = ref<number[]>([])
  const selectedRows = ref<FileItem[]>([])

  function clearSelection() {
    selectedRowKeys.value = []
    selectedRows.value = []
  }

  function handleMultipleSelect(payload: any): void {
    if (payload === 'over') return

    if (Array.isArray(payload)) {
      const pageIds = payload.map((item: FileItem) => Number(item.id)).filter((id) => Number.isFinite(id))
      const currentSet = new Set(selectedRowKeys.value)
      const allSelected = pageIds.length > 0 && pageIds.every((id) => currentSet.has(id))
      if (allSelected) {
        selectedRowKeys.value = selectedRowKeys.value.filter((id) => !pageIds.includes(id))
        selectedRows.value = selectedRows.value.filter((item) => !pageIds.includes(Number(item.id)))
      } else {
        const rowMap = new Map(selectedRows.value.map((item) => [Number(item.id), item] as const))
        payload.forEach((item: FileItem) => rowMap.set(Number(item.id), item))
        selectedRowKeys.value = Array.from(new Set([...selectedRowKeys.value, ...pageIds]))
        selectedRows.value = Array.from(rowMap.values())
      }
      return
    }

    if (payload?.record?.id == null) return
    const id = Number(payload.record.id)
    if (!Number.isFinite(id)) return
    const exists = selectedRowKeys.value.includes(id)
    if (exists) {
      selectedRowKeys.value = selectedRowKeys.value.filter((item) => item !== id)
      selectedRows.value = selectedRows.value.filter((item) => Number(item.id) !== id)
      return
    }
    selectedRowKeys.value = [...selectedRowKeys.value, id]
    if (payload.record) selectedRows.value = [...selectedRows.value, payload.record as FileItem]
  }

  function toggleGridItemSelect(file: FileItem, event?: MouseEvent): void {
    if (!multiSelectEnabled.value) return
    event?.preventDefault()
    event?.stopPropagation()
    const id = Number(file.id)
    if (!Number.isFinite(id)) return
    const exists = selectedRowKeys.value.includes(id)
    if (exists) {
      selectedRowKeys.value = selectedRowKeys.value.filter((item) => item !== id)
      selectedRows.value = selectedRows.value.filter((item) => Number(item.id) !== id)
      return
    }
    selectedRowKeys.value = [...selectedRowKeys.value, id]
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
