import { defineComponent, ref, computed, onMounted, onUnmounted, inject, watch, nextTick } from 'vue'
import { Card, Flex, Spin, Progress, Tag } from '@pkg/ui'
import { CloseOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'
import { Button,  UiAntIcon, message } from '@pkg/ui'
import { searchApi, configApi, fileApi } from '@/api'
import { recentApi } from '@/api'
import { useIndexingStore } from '@/stores/indexing'
import { useNotificationStore } from '@/stores/notifications'
import useModal from '@pkg/core/src/hooks/useModal'
import { useSearchTable, useTableAction } from '@pkg/core/src/components/search-table'
import type { SearchTableConfig } from '@pkg/core/src/components/search-table'
import ExtraSettingsContent from './components/ExtraSettingsContent'
import FileGridView from './components/FileGridView'
import { useFilePreviewModal } from './composables/useFilePreviewModal'
import { useListLayout } from './composables/useListLayout'
import { useFileSearchTableConfig } from './composables/useFileSearchTableConfig'
import { useFileSelection } from './composables/useFileSelection'
import { useFileBatchActions } from './composables/useFileBatchActions'
import { openDirectoryPicker } from '@/composables/useDirectoryPicker'
import type { FileItem } from './types'
import {
  GRID_COLUMN_OPTIONS,
  EXTRA_SETTINGS_MODAL_WIDTH
} from './constants'
import './index.scss'



export default defineComponent({
  name: 'FileSearch',
  setup() {
    const PAGE_CLASS_HIDE_DEV_TOOLS = 'file-search-page--hide-dev-tools'
    const showIndexProgress = ref(true)
    const extraSettingsLoading = ref(false)
    const tableReady = ref(false)
    const {
      multiSelectEnabled,
      selectedRowKeys,
      selectedRows,
      clearSelection,
      toggleMultiSelect,
      handleMultipleSelect,
      toggleGridItemSelect
    } = useFileSelection()
    

    const {
      mode: layoutMode,
      gridColumns,
      setMode: setLayoutMode,
      setGridColumns,
      isGrid: isGridMode
    } = useListLayout()


    const enablePersistFilters = ref(false)
    const selectedDirectories = ref<string[]>([])
    const excludedDirectories = ref<string[]>([])
    const directoryOptions = ref<Array<{ label: string; value: string }>>([])
    const directoryTreeOptions = ref<any[]>([])
    const openImagePreview = inject('openImagePreview') as ((filePath: string) => void) | undefined
    const openMediaPlayer = inject('openMediaPlayer') as ((filePath: string, fileSize?: number) => void) | undefined

    const directoryFilterTags = computed(() => {
      if (!selectedDirectories.value.length) return [] as string[]
      return selectedDirectories.value
    })



    async function loadDirectoryOptions(keyword: string = ''): Promise<void> {
      try {
        const res = await searchApi.getDirectorySuggestions(keyword, 120)
        directoryOptions.value = (res.directories || []).map((item) => ({ label: item, value: item }))
      } catch (error) {
        console.error('[FileSearch] 加载目录候选失败:', error)
      }
    }

    async function onDirectorySearch(keyword: string): Promise<void> {
      await loadDirectoryOptions(keyword)
    }

    async function loadDirectoryTreeRoot(): Promise<void> {
      try {
        const res = await fileApi.getDirectoryTree('')
        directoryTreeOptions.value = (res.nodes || []).map((item: any) => ({
          label: item.label,
          value: item.value,
          isLeaf: false
        }))
      } catch (error) {
        console.error('[FileSearch] 加载目录树根节点失败:', error)
      }
    }

    async function loadDirectoryChildren(selectedOptions: any[]): Promise<void> {
      const targetOption = selectedOptions[selectedOptions.length - 1]
      if (!targetOption) return
      targetOption.loading = true
      try {
        const res = await fileApi.getDirectoryTree(String(targetOption.value || ''))
        targetOption.children = (res.nodes || []).map((item: any) => ({
          label: item.label,
          value: item.value,
          isLeaf: false
        }))
      } catch (error) {
        console.error('[FileSearch] 加载子目录失败:', error)
        targetOption.children = []
      } finally {
        targetOption.loading = false
      }
    }

    async function pickDirectory(): Promise<void> {
      try {
        const picker = window.electronAPI?.pickDirectory
        if (typeof picker !== 'function') {
          message.warning('当前环境不支持目录选择器，请手动输入目录')
          return
        }

        const result = await picker()
        if (!result?.success || !result.path) {
          return
        }

        const selectedPath = String(result.path).trim()
        if (!selectedPath) {
          return
        }

        if (!selectedDirectories.value.includes(selectedPath)) {
          selectedDirectories.value = [...selectedDirectories.value, selectedPath]
        }

        if (!directoryOptions.value.some((item) => item.value === selectedPath)) {
          directoryOptions.value = [{ label: selectedPath, value: selectedPath }, ...directoryOptions.value]
        }
      } catch (error) {
        console.error('[FileSearch] 选择目录失败:', error)
        message.error('选择目录失败')
      }
    }

    async function openExtraSettings(): Promise<void> {
      extraSettingsLoading.value = true
      let modal: { close?: () => void } | null = null

      modal = useModal({
        title: '文件搜索扩展设置',
        width: EXTRA_SETTINGS_MODAL_WIDTH,
        content: (
          <ExtraSettingsContent
            enablePersistFiltersRef={enablePersistFilters}
            selectedDirectoriesRef={selectedDirectories}
            excludedDirectoriesRef={excludedDirectories}
            directoryOptionsRef={directoryOptions}
            onDirectorySearch={onDirectorySearch}
            onPickDirectory={pickDirectory}
            directoryTreeOptionsRef={directoryTreeOptions}
            onLoadDirectoryChildren={loadDirectoryChildren}
            loadingRef={extraSettingsLoading}
          />
        ),
        footer: () => (
          <div class="file-search-extra-settings-footer">
            <Button
              onClick={() => {
                modal?.close?.()
              }}
            >
              取消
            </Button>
            <Button
              type="primary"
              disabled={extraSettingsLoading.value}
              onClick={async () => {
                await applyExtraSettings()
                modal?.close?.()
              }}
            >
              确认
            </Button>
          </div>
        ),
        afterClose: () => {
          extraSettingsLoading.value = false
        }
      })

      try {
        await Promise.all([
          loadExtraSettings(),
          loadDirectoryOptions(''),
          loadDirectoryTreeRoot()
        ])
      } finally {
        extraSettingsLoading.value = false
      }
    }

    async function persistExtraSettings(): Promise<void> {
      if (!enablePersistFilters.value) {
        await configApi.clearFileSearchExtraSettings()
        return
      }
      await configApi.saveFileSearchExtraSettings({
        enablePersistFilters: true,
        directoryPaths: selectedDirectories.value,
        excludedDirectoryPaths: excludedDirectories.value
      })
    }

    async function applyExtraSettings(): Promise<void> {
      try {
        const normalizePath = (value: string) => String(value || '')
          .trim()
          .replace(/\//g, '\\')
          .replace(/\\+$/, '')
          .toLowerCase()

        const includeSet = new Set(
          selectedDirectories.value.map(normalizePath).filter(Boolean)
        )
        const conflict = excludedDirectories.value
                                            .map((item) => String(item || '').trim())
                                            .find((item) => includeSet.has(normalizePath(item)))

        if (conflict) {
          message.warning(`目录冲突：${conflict} 同时存在于"包含目录"和"排除目录"中，请先调整后再保存`)
          return
        }

        await persistExtraSettings()
        await refreshTable()
        message.success('扩展设置已生效')
      } catch (error) {
        console.error('[FileSearch] 保存扩展设置失败:', error)
        message.error('保存扩展设置失败')
      }
    }

    async function loadExtraSettings(): Promise<void> {
      try {
        const res = await configApi.getFileSearchExtraSettings()
        const settings = res?.settings
        if (!settings) return
        enablePersistFilters.value = Boolean(settings.enablePersistFilters)
        selectedDirectories.value = Array.isArray(settings.directoryPaths)
          ? settings.directoryPaths.map((item: unknown) => String(item || '').trim()).filter(Boolean)
          : []
        excludedDirectories.value = Array.isArray(settings.excludedDirectoryPaths)
          ? settings.excludedDirectoryPaths.map((item: unknown) => String(item || '').trim()).filter(Boolean)
          : []
      } catch (error) {
        console.error('[FileSearch] 读取扩展设置失败:', error)
      }
    }

    async function openFile(file: FileItem): Promise<void> {
      try {
        const response = await searchApi.openFile(file.path)
        if (response.success) {
          message.success(`已打开: ${file.name}`)
          recentApi.recordAccess({
            file_id: file.id,
            path: file.path,
            name: file.name,
            access_type: 'open'
          }).catch(console.error)
        }
      } catch (error) {
        console.error('[FileSearch] Open error:', error)
        message.error('打开文件失败')
      }
    }

    const { previewFile, dispose } = useFilePreviewModal({
      openImagePreview,
      openMediaPlayer,
      openFile
    })

    async function openInExplorer(file: FileItem): Promise<void> {
      try {
        const response = await searchApi.openInSystem(file.path)
        if (response.success) {
          message.success('已在资源管理器中打开')
        }
      } catch (error) {
        console.error('[FileSearch] Explorer error:', error)
        message.error('打开失败')
      }
    }

    async function openWithSystem(file: FileItem): Promise<void> {
      try {
        const fullPath = resolveFullPath(file)
        const response = await fileApi.openWithSystem(fullPath || file.path)
        if (response.success) {
          message.success(`已使用系统播放器打开: ${file.name}`)
          recentApi.recordAccess({
            file_id: file.id,
            path: file.path,
            name: file.name,
            access_type: 'open'
          }).catch(console.error)
        }
      } catch (error) {
        console.error('[FileSearch] Open with system error:', error)
        message.error('系统打开失败')
      }
    }

    async function ensureRecycleBinPath(): Promise<string | null> {
      // 优先从数据库获取垃圾桶配置
      try {
        const res = await configApi.getRecycleBinConfig()
        if (res.success && res.data?.path) {
          return res.data.path
        }
      } catch (error) {
        console.error('[FileSearch] 获取垃圾桶配置失败:', error)
      }

      // 数据库没有配置，弹出目录选择器让用户选择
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
      try {
        // 保存到 config store
        const loadedConfig = await configApi.loadConfig() as any
        const nextConfig = {
          ...loadedConfig,
          paths: {
            ...(loadedConfig?.paths || {}),
            recycleBinPath: selectedPath
          }
        }
        await configApi.saveConfig(nextConfig)
        // 同步保存到数据库
        await configApi.saveRecycleBinConfig(selectedPath)
        message.success('垃圾桶目录已保存')
        return selectedPath
      } catch (error) {
        console.error('[FileSearch] 保存垃圾桶目录失败:', error)
        message.error('保存垃圾桶目录失败')
        return selectedPath
      }
    }

    const indexingStore = useIndexingStore()
    const notificationStore = useNotificationStore()
    const indexStatus = computed(() => ({
      isIndexing: indexingStore.isIndexing,
      totalFiles: indexingStore.isIndexing ? indexingStore.totalFiles : indexingStore.fileCounts.all,
      indexedFiles: indexingStore.currentFile,
      currentPath: indexingStore.currentPath,
      lastIndexed: null
    }))

    async function initIndexStatus(): Promise<void> {
      await indexingStore.initialize()
      try {
        const response = await searchApi.getSearchHistory(10)
        if (!response.success) {
          console.error('[FileSearch] Failed to load history')
        }
      } catch (error) {
        console.error('[FileSearch] Failed to load history:', error)
      }
    }

    const LayoutToggle = defineComponent({
      name: 'FileSearchLayoutToggle',
      setup() {
        return () => (
          <div class="fm-layout-toggle" role="radiogroup" aria-label="排列方式切换">
            <button
              class={['fm-layout-toggle__btn', { 'fm-layout-toggle__btn--active': layoutMode.value === 'table' }]}
              role="radio"
              aria-checked={layoutMode.value === 'table'}
              title="表格视图"
              onClick={() => setLayoutMode('table')}
            >
              <UiAntIcon name="TableOutlined"/>
            </button>
            <button
              class={['fm-layout-toggle__btn', { 'fm-layout-toggle__btn--active': layoutMode.value === 'grid' }]}
              role="radio"
              aria-checked={layoutMode.value === 'grid'}
              title="网格视图"
              onClick={() => setLayoutMode('grid')}
            >
              <UiAntIcon name="AppstoreOutlined"/>
            </button>
          </div>
        )
      }
    })

    const GridColumnSlider = defineComponent({
      name: 'FileSearchGridColumnSlider',
      setup() {
        return () => (
          <div class="fm-grid-column-slider" role="group" aria-label="每行列数">
            <span class="fm-grid-column-slider__label">每行</span>
            <div class="fm-grid-column-slider__track">
              {GRID_COLUMN_OPTIONS.map((col) => (
                <button
                  key={col}
                  class={['fm-grid-column-slider__step', { 'fm-grid-column-slider__step--active': gridColumns.value === col }]}
                  title={`${col} 个`}
                  onClick={() => setGridColumns(col)}
                >
                  <span class="fm-grid-column-slider__dot"/>
                </button>
              ))}
              <div class="fm-grid-column-slider__fill"/>
            </div>
            <span class="fm-grid-column-slider__value">{gridColumns.value} 个</span>
          </div>
        )
      }
    })

    const ToolbarExtra = defineComponent({
      name: 'FileSearchToolbarExtra',
      setup() {
        return () => (
          <div class="file-search-toolbar-extra">
            <LayoutToggle/>
            {isGridMode() && <GridColumnSlider/>}
            <div class="file-search-toolbar-extra__divider"/>
            <Button
              type={multiSelectEnabled.value ? 'primary' : 'default'}
              onClick={() => {
                toggleMultiSelect()
              }}
            >
              <UiAntIcon name={multiSelectEnabled.value ? 'CheckSquareFilled' : 'CheckSquareOutlined'}
                         class="fm-toolbar-icon"/>
              {multiSelectEnabled.value ? '关闭多选' : '多选'}
            </Button>
            {multiSelectEnabled.value && (
              <>
                <Button disabled={selectedRowKeys.value.length === 0} onClick={() => {
                  void handleBatchMove()
                }}>
                  移动
                </Button>
                <Button danger disabled={selectedRowKeys.value.length === 0} onClick={() => {
                  void handleBatchDelete()
                }}>
                  删除
                </Button>
              </>
            )}
            {directoryFilterTags.value.length > 0 && (
              <div class="summary-tags">
                {directoryFilterTags.value.map((tag) => <Tag key={tag}>{tag}</Tag>)}
              </div>
            )}
            <Button
              title="扩展设置"
              onClick={openExtraSettings}
            >
              <UiAntIcon name="SettingOutlined" class="fm-toolbar-icon"/>
              设置
            </Button>
          </div>
        )
      }
    })

    let openDeleteConfirmModal = (_file: FileItem) => {
      console.warn('openDeleteConfirmModal not initialized yet')
    }

    const { normalTableConfig, multipleTableConfig } = useFileSearchTableConfig({
      toolbar: <ToolbarExtra/>,
      selectedDirectories,
      excludedDirectories,
      selectedRowKeys,
      handleMultipleSelect,
      previewFile,
      openFile,
      openInExplorer,
      openDeleteConfirmModal: (file: FileItem) => openDeleteConfirmModal(file)
    })

    const {
      Table: NormalFileTable,
      refresh: refreshNormalTable,
      dataRef: normalDataRef
    } = useSearchTable(normalTableConfig)
    const {
      Table: MultipleFileTable,
      refresh: refreshMultipleTable,
      dataRef: multipleDataRef
    } = useSearchTable(multipleTableConfig)

    const currentDataRef = computed(() => {
      return multiSelectEnabled.value ? multipleDataRef : normalDataRef
    })

    const refreshTable = async () => {
      if (multiSelectEnabled.value) {
        refreshMultipleTable()
      } else {
        refreshNormalTable()
      }
    }

    const {
      globalActionLoading,
      handleBatchMove,
      handleBatchDelete,
      openDeleteConfirmModal: realOpenDeleteConfirmModal
    } = useFileBatchActions({
      selectedRowKeys,
      clearSelection,
      refreshTable,
      ensureRecycleBinPath,
      loadDirectoryTreeRoot,
      loadDirectoryChildren,
      directoryTreeOptions
    })

    openDeleteConfirmModal = realOpenDeleteConfirmModal

    const currentFiles = computed<FileItem[]>(() => currentDataRef.value?.value || [])

    const gridContainerRef = ref<HTMLElement | null>(null)

    function hideTableBodyWhenGrid() {
      void nextTick(() => {
        if (!gridContainerRef.value) return
        const tableEls = gridContainerRef.value.querySelectorAll('.st-table-inner')
        tableEls.forEach((el) => {
          (el as HTMLElement).style.display = isGridMode() ? 'none' : ''
        })
      })
    }

    watch(layoutMode, () => {
      hideTableBodyWhenGrid()
    })

    watch([() => normalDataRef.value, () => multipleDataRef.value], () => {
      if (isGridMode()) {
        hideTableBodyWhenGrid()
      }
    })

    onMounted(async () => {
      document.body.classList.add(PAGE_CLASS_HIDE_DEV_TOOLS)
      await initIndexStatus()
      await notificationStore.refreshUnreadCount()
      tableReady.value = true
      hideTableBodyWhenGrid()
    })

    onUnmounted(() => {
      document.body.classList.remove(PAGE_CLASS_HIDE_DEV_TOOLS)
      dispose()
    })

    return () => (
      <div class="file-search-page">
        {globalActionLoading.value && (
          <div class="file-search-global-loading-mask">
            <Spin spinning={true} size="large" tip="正在执行批量任务，请稍候..."/>
          </div>
        )}
        <div class="main-layout">
          <main class="content-section">
            {showIndexProgress.value && indexStatus.value.isIndexing && (
              <Card class={['mb-3', { 'indexing-card': indexStatus.value.isIndexing }]}>
                {indexStatus.value.isIndexing ? (
                  <Flex gap="small" align="center" class="indexing-row">
                    <Spin size="small"/>
                    <div class="indexing-main">
                      <div>正在建立文件索引... {indexStatus.value.indexedFiles} / {indexStatus.value.totalFiles}</div>
                      <Progress
                        percent={indexStatus.value.totalFiles > 0 ? Math.round(indexStatus.value.indexedFiles / indexStatus.value.totalFiles * 100) : 0}
                        show-info={false}
                        size="small"
                      />
                      <div class="text-truncate indexing-path-text">{indexStatus.value.currentPath}</div>
                    </div>
                    <Button
                      class="indexing-close-btn"
                      type="text"
                      size="small"
                      onClick={() => {
                        showIndexProgress.value = false
                      }}
                      v-slots={{ icon: () => <CloseOutlined/> }}
                    />
                  </Flex>
                ) : (
                  <Flex gap="small" align="center">
                    <InfoCircleOutlined class="warn-icon"/>
                    <span>正在准备文件索引...</span>
                  </Flex>
                )}
              </Card>
            )}

            <div class="search-content" ref={gridContainerRef}>
              {tableReady.value
                ? (
                  <>
                    <div class={['fm-search-table-wrapper', {
                      'fm-search-table--grid': isGridMode(),
                      'fm-search-table--multi': !isGridMode() && multiSelectEnabled.value
                    }]}>
                      {!isGridMode() && multiSelectEnabled.value ? (
                        <MultipleFileTable/>
                      ) : (
                        <NormalFileTable/>
                      )}
                    </div>
                    {isGridMode() && (
                      <FileGridView
                        files={currentFiles.value}
                        gridColumns={gridColumns.value}
                        multiSelectEnabled={multiSelectEnabled.value}
                        selectedRowKeys={selectedRowKeys.value}
                        onToggleGridItemSelect={toggleGridItemSelect}
                        onPreviewFile={previewFile}
                        onOpenWithSystem={openWithSystem}
                        onOpenInExplorer={openInExplorer}
                        onDeleteFile={openDeleteConfirmModal}
                      />
                    )}
                  </>
                )
                : <Card><Spin size="small"/> 正在加载筛选配置...</Card>}
            </div>
          </main>
        </div>

      </div>
    )
  }
})
