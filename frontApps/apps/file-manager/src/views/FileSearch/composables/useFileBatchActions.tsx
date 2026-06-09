import { ref, type Ref } from 'vue'
import { Button, Cascader, Tag, message } from '@pkg/ui'
import useModal from '@pkg/core/src/hooks/useModal'
import { searchApi } from '@/api'
import { DELETE_CONFIRM_MODAL_WIDTH, MAX_RECENT_MOVE_DIRECTORIES, MOVE_TARGET_MODAL_WIDTH } from '../constants'
import type { FileItem } from '../types'

interface UseFileBatchActionsOptions {
  selectedRowKeys: Ref<number[]>
  clearSelection: () => void
  refreshTable: () => Promise<void>
  ensureRecycleBinPath: () => Promise<string | null>
  loadDirectoryTreeRoot: () => Promise<void>
  loadDirectoryChildren: (selectedOptions: any[]) => Promise<void>
  directoryTreeOptions: Ref<any[]>
}

export function useFileBatchActions(options: UseFileBatchActionsOptions) {
  const deleting = ref(false)
  const globalActionLoading = ref(false)
  const recentMoveDirectories = ref<string[]>([])

  function openDeleteConfirmModal(file: FileItem): void {
    let modal: { close?: () => void; setLoading?: (loading: boolean) => void } | null = null
    modal = useModal({
      title: '确认删除',
      width: DELETE_CONFIRM_MODAL_WIDTH,
      destroyOnClose: true,
      content: () => (
        <div>
          <p>确定要删除文件 "{file.name}" 吗？</p>
          <p class="delete-hint">文件会被移动到你在设置页配置的垃圾桶目录，且列表查询会自动排除垃圾桶目录。</p>
        </div>
      ),
      actions: () => (
        <div class="file-preview-modal-footer">
          <Button onClick={() => modal?.close?.()}>取消</Button>
          <Button
            danger
            type="primary"
            disabled={deleting.value}
            onClick={() => {
              void confirmDeleteAction(file, modal || undefined)
            }}
          >
            确认删除
          </Button>
        </div>
      )
    })
  }

  async function confirmDeleteAction(file: FileItem, modal?: { setLoading?: (loading: boolean) => void; close?: () => void }): Promise<void> {
    deleting.value = true
    modal?.setLoading?.(true)
    try {
      const recyclePath = await options.ensureRecycleBinPath()
      if (!recyclePath) return
      const response = await searchApi.deleteFile(file.id)
      if (response.success) {
        message.success('文件已移入垃圾桶')
        modal?.close?.()
        await options.refreshTable()
      }
    } catch (error) {
      console.error('[FileSearch] Delete error:', error)
      message.error((error as Error)?.message ? `删除失败：${(error as Error).message}` : '删除失败')
    } finally {
      modal?.setLoading?.(false)
      deleting.value = false
    }
  }

  async function pickMoveTargetDirectoryByBrowser(): Promise<string | null> {
    await options.loadDirectoryTreeRoot()
    const selectedValue = ref<string>('')
    return new Promise((resolve) => {
      let modal: { close?: () => void; setLoading?: (loading: boolean) => void } | null = null
      const closeWith = (value: string | null) => {
        resolve(value)
        modal?.close?.()
      }

      const executeMove = async (targetPath: string) => {
        const value = String(targetPath || '').trim()
        if (!value) {
          message.warning('请先选择目标目录')
          return
        }
        modal?.setLoading?.(true)
        globalActionLoading.value = true
        try {
          const response = await searchApi.batchMove(options.selectedRowKeys.value, value)
          const movedCount = Number(response?.movedCount || 0)
          const errorCount = Array.isArray(response?.errors) ? response.errors.length : 0
          message.success(`移动完成：成功 ${movedCount}，失败 ${errorCount}`)
          const deduped = recentMoveDirectories.value.filter((item) => item !== value)
          recentMoveDirectories.value = [value, ...deduped].slice(0, MAX_RECENT_MOVE_DIRECTORIES)
          options.clearSelection()
          await options.refreshTable()
          closeWith(value)
        } catch (error) {
          console.error('[FileSearch] Batch move error:', error)
          message.error('批量移动失败')
        } finally {
          modal?.setLoading?.(false)
          globalActionLoading.value = false
        }
      }

      modal = useModal({
        title: '选择目标目录',
        width: MOVE_TARGET_MODAL_WIDTH,
        destroyOnClose: true,
        content: () => (
          <div>
            <Cascader
              popupClassName="file-search-directory-cascader-popup"
              value={selectedValue.value ? [selectedValue.value] : []}
              options={options.directoryTreeOptions.value}
              loadData={options.loadDirectoryChildren}
              changeOnSelect
              placeholder="请选择一个目标目录（盘符 -> 子目录）"
              onChange={(valuePaths: any[]) => {
                const arr = Array.isArray(valuePaths) ? valuePaths : []
                const last = arr[arr.length - 1]
                selectedValue.value = String(last || '').trim()
              }}
            />
            {recentMoveDirectories.value.length > 0 && (
              <div class="recent-directory-section">
                <div class="recent-directory-title">最近使用目录（点击即执行）</div>
                <div class="recent-directory-tags">
                  {recentMoveDirectories.value.map((dir) => (
                    <Tag key={dir} class="recent-directory-tag" onClick={() => { void executeMove(dir) }}>{dir}</Tag>
                  ))}
                </div>
              </div>
            )}
          </div>
        ),
        actions: () => (
          <div class="file-preview-modal-footer">
            <Button onClick={() => closeWith(null)}>取消</Button>
            <Button type="primary" onClick={() => { void executeMove(selectedValue.value) }}>确认</Button>
          </div>
        ),
        onCancel: () => closeWith(null)
      })
    })
  }

  async function pickMoveTargetDirectory(): Promise<string | null> {
    const picker = window.electronAPI?.pickDirectory
    if (typeof picker === 'function') {
      const result = await picker()
      if (!result?.success || !result.path) return null
      return String(result.path).trim()
    }
    return pickMoveTargetDirectoryByBrowser()
  }

  async function handleBatchMove(): Promise<void> {
    if (options.selectedRowKeys.value.length === 0) {
      message.warning('请先选择文件')
      return
    }
    const targetDirectory = await pickMoveTargetDirectory()
    if (!targetDirectory) return
  }

  async function handleBatchDelete(): Promise<void> {
    if (options.selectedRowKeys.value.length === 0) {
      message.warning('请先选择文件')
      return
    }
    try {
      globalActionLoading.value = true
      const recyclePath = await options.ensureRecycleBinPath()
      if (!recyclePath) return
      const response = await searchApi.batchDelete(options.selectedRowKeys.value)
      const deletedCount = Number(response?.deletedCount || 0)
      const errorCount = Array.isArray(response?.errors) ? response.errors.length : 0
      message.success(`删除完成：成功 ${deletedCount}，失败 ${errorCount}`)
      options.clearSelection()
      await options.refreshTable()
    } catch (error) {
      console.error('[FileSearch] Batch delete error:', error)
      message.error('批量删除失败')
    } finally {
      globalActionLoading.value = false
    }
  }

  return {
    deleting,
    globalActionLoading,
    recentMoveDirectories,
    openDeleteConfirmModal,
    handleBatchMove,
    handleBatchDelete
  }
}
