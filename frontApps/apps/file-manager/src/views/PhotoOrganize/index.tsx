import { defineComponent, ref, computed, onMounted, onUnmounted, h, inject } from 'vue'
import { Card, Button, Select, Tag, Tooltip, Empty, Spin, Badge, Statistic, Row, Col } from '@pkg/ui'
import useModal from '@pkg/core/src/hooks/useModal'
import { useSearchTable, useTableAction } from '@pkg/core/src/components/search-table'
import type { SearchTableConfig } from '@pkg/core/src/components/search-table'
import { photoApi, fileApi } from '@/api'
import type { PhotoLibrary, PhotoItem, PhotoTag, GlobalStats } from '@/api/modules/photo'
import FileIcon from '@/components/FileIcon/index.vue'
import './index.scss'

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico']
const VIDEO_EXTENSIONS = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm']

function isImageFile(ext: string): boolean {
  return IMAGE_EXTENSIONS.includes(ext.toLowerCase())
}

function isVideoFile(ext: string): boolean {
  return VIDEO_EXTENSIONS.includes(ext.toLowerCase())
}

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let unitIndex = 0
  let value = bytes
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex++
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`
}

function formatDate(dateStr: string): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleDateString('zh-CN') + ' ' + date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default defineComponent({
  name: 'PhotoOrganize',
  setup() {
    // ==================== State ====================
    const libraries = ref<PhotoLibrary[]>([])
    const tags = ref<PhotoTag[]>([])
    const stats = ref<GlobalStats | null>(null)
    const selectedLibraryId = ref<number | null>(null)
    const selectedTags = ref<number[]>([])
    const loading = ref(false)
    const scanProgress = ref<Map<number, { isScanning: boolean; current: number; total: number }>>(new Map())
    const progressTimer = ref<NodeJS.Timeout | null>(null)

    // ==================== Computed ====================
    const selectedLibrary = computed(() => {
      if (!selectedLibraryId.value) return null
      return libraries.value.find(lib => lib.id === selectedLibraryId.value) || null
    })

    const authorTags = computed(() => tags.value.filter(t => t.type === 'author'))
    const collectionTags = computed(() => tags.value.filter(t => t.type === 'collection'))
    const generalTags = computed(() => tags.value.filter(t => t.type === 'general'))

    // ==================== Methods ====================
    async function loadLibraries() {
      const res = await photoApi.getLibraries()
      if (res.success && res.data) {
        libraries.value = res.data
        // 如果有库且未选择，默认选择第一个启用的
        if (!selectedLibraryId.value) {
          const enabled = res.data.find(lib => lib.isEnabled)
          if (enabled) {
            selectedLibraryId.value = enabled.id
          }
        }
      }
    }

    async function loadTags() {
      const res = await photoApi.getTags()
      if (res.success && res.data) {
        tags.value = res.data
      }
    }

    async function loadStats() {
      const res = await photoApi.getGlobalStats()
      if (res.success && res.data) {
        stats.value = res.data
      }
    }

    async function handleScan(libraryId: number) {
      const res = await photoApi.scanLibrary(libraryId)
      if (res.success) {
        startProgressPolling()
      }
    }

    async function handleRescan(libraryId: number) {
      const res = await photoApi.rescanLibrary(libraryId)
      if (res.success) {
        startProgressPolling()
      }
    }

    async function checkScanProgress() {
      for (const lib of libraries.value) {
        const res = await photoApi.getScanProgress(lib.id)
        if (res.success && res.data) {
          scanProgress.value.set(lib.id, {
            isScanning: res.data.isScanning,
            current: res.data.currentFile,
            total: res.data.totalFiles
          })
        }
      }

      // 如果没有正在扫描的任务，停止轮询
      const hasScanning = Array.from(scanProgress.value.values()).some(p => p.isScanning)
      if (!hasScanning && progressTimer.value) {
        clearInterval(progressTimer.value)
        progressTimer.value = null
        // 刷新数据
        await loadLibraries()
        await loadStats()
      }
    }

    function startProgressPolling() {
      if (progressTimer.value) return
      progressTimer.value = setInterval(checkScanProgress, 1000)
    }

    function openLibraryConfig() {
      // 打开配置弹窗
      import('./components/PhotoConfigModal').then(({ openPhotoConfigModal }) => {
        openPhotoConfigModal({
          libraries: libraries.value,
          onRefresh: async () => {
            await loadLibraries()
            await loadStats()
          }
        })
      })
    }

    function getMediaUrl(item: PhotoItem): string {
      const fullPath = `${item.path}\\${item.name}`
      return fileApi.getMediaUrl(fullPath)
    }

    // ==================== Table Config ====================
    const tableConfig = computed<SearchTableConfig>(() => ({
      key: 'photo-organize-table',
      title: '写真列表',
      toolbar: (
        <div class="photo-organize-toolbar">
          <div class="toolbar-left">
            <Select
              value={selectedLibraryId.value}
              onUpdate:value={(val: number) => { selectedLibraryId.value = val }}
              options={libraries.value.map(lib => ({
                label: `${lib.name} (${lib.fileCount})`,
                value: lib.id,
                disabled: !lib.isEnabled
              }))}
              placeholder="选择写真库"
              style={{ width: '200px' }}
            />
            {selectedLibrary.value?.scanStatus === 'scanning' && (
              <Badge status="processing" text="扫描中..." />
            )}
          </div>
          <div class="toolbar-right">
            <Button onClick={openLibraryConfig}>写真库配置</Button>
            {selectedLibraryId.value && (
              <>
                <Button onClick={() => handleScan(selectedLibraryId.value!)}>扫描</Button>
                <Button onClick={() => handleRescan(selectedLibraryId.value!)}>重新扫描</Button>
              </>
            )}
          </div>
        </div>
      ),
      requestURL: '/api/photos/items',
      filter: {
        list: [
          {
            key: 'keyword',
            label: '关键词',
            type: 'input',
            fixed: true,
            config: {
              placeholder: '文件名/文件夹名'
            }
          },
          {
            key: 'type',
            label: '类型',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            config: {
              options: [
                { label: '全部', value: 'all' },
                { label: '图片', value: 'image' },
                { label: '视频', value: 'video' }
              ]
            }
          },
          {
            key: 'tagIds',
            label: '标签',
            type: 'select',
            autoSearchOnChange: true,
            config: {
              mode: 'multiple',
              placeholder: '选择标签筛选',
              options: tags.value.map(tag => ({
                label: tag.name,
                value: tag.id
              }))
            }
          }
        ],
        default: { type: 'all' }
      },
      onInterceptRequest: (params: any) => {
        const result: any = {
          page: params.current || 1,
          pageSize: params.size || 20
        }

        if (selectedLibraryId.value) {
          result.libraryId = selectedLibraryId.value
        }

        if (params.keyword) {
          result.keyword = params.keyword
        }

        if (params.type && params.type !== 'all') {
          result.type = params.type
        }

        if (params.tagIds?.length) {
          result.tagIds = JSON.stringify(params.tagIds)
        }

        return result
      },
      onInterceptResponse: (res: any) => {
        if (res.success && res.data) {
          return {
            list: res.data.list || [],
            total: res.data.total || 0
          }
        }
        return { list: [], total: 0 }
      },
      table: {
        scroll: { x: 1200 },
        columns: [
          {
            dataIndex: 'name',
            title: '文件',
            width: 300,
            customRender: ({ record }: { record: PhotoItem }) => {
              const isImage = isImageFile(record.extension)
              const isVideo = isVideoFile(record.extension)
              const mediaUrl = getMediaUrl(record)

              return (
                <div class="photo-file-cell">
                  <div class="photo-thumbnail">
                    {isImage ? (
                      <img src={mediaUrl} alt={record.name} loading="lazy" />
                    ) : isVideo ? (
                      <video src={mediaUrl} preload="metadata" />
                    ) : (
                      <FileIcon extension={record.extension} size={40} />
                    )}
                  </div>
                  <div class="photo-file-info">
                    <div class="photo-file-name">{record.name}</div>
                    <div class="photo-file-meta">
                      <Tag size="small">{record.extension.toUpperCase()}</Tag>
                      <span>{formatFileSize(record.size)}</span>
                    </div>
                  </div>
                </div>
              )
            }
          },
          {
            dataIndex: 'folderName',
            title: '文件夹',
            width: 200,
            customRender: ({ record }: { record: PhotoItem }) => (
              <Tag color="blue">{record.folderName}</Tag>
            )
          },
          {
            dataIndex: 'type',
            title: '类型',
            width: 80,
            customRender: ({ record }: { record: PhotoItem }) => (
              <Tag color={record.type === 'image' ? 'green' : 'orange'}>
                {record.type === 'image' ? '图片' : '视频'}
              </Tag>
            )
          },
          {
            dataIndex: 'modifiedTime',
            title: '修改时间',
            width: 160,
            customRender: ({ record }: { record: PhotoItem }) => formatDate(record.modifiedTime)
          },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 120,
            fixed: 'right',
            customRender: ({ record }: { record: PhotoItem }) => useTableAction({
              list: [
                {
                  title: '预览',
                  onClick: () => {
                    // 预览逻辑
                    const mediaUrl = getMediaUrl(record)
                    if (isImageFile(record.extension)) {
                      // 图片预览
                      const openImagePreview = inject<(path: string) => void>('openImagePreview')
                      openImagePreview?.(mediaUrl)
                    } else if (isVideoFile(record.extension)) {
                      // 视频预览
                      const openMediaPlayer = inject<(path: string, size?: number) => void>('openMediaPlayer')
                      openMediaPlayer?.(mediaUrl, record.size)
                    }
                  }
                },
                {
                  title: '打开目录',
                  onClick: () => {
                    // 打开目录
                  }
                }
              ]
            })
          }
        ]
      }
    }))

    const { Table: PhotoTable, refresh: refreshTable } = useSearchTable(tableConfig.value as SearchTableConfig)

    // ==================== Lifecycle ====================
    onMounted(async () => {
      loading.value = true
      await Promise.all([
        loadLibraries(),
        loadTags(),
        loadStats()
      ])
      loading.value = false
      startProgressPolling()
    })

    onUnmounted(() => {
      if (progressTimer.value) {
        clearInterval(progressTimer.value)
      }
    })

    // ==================== Render ====================
    return () => (
      <div class="photo-organize-page">
        {/* 统计卡片 */}
        <Row gutter={16} class="stats-row">
          <Col span={6}>
            <Card>
              <Statistic
                title="写真库数量"
                value={stats.value?.libraryCount || 0}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="总文件数"
                value={stats.value?.totalFiles || 0}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="图片数量"
                value={stats.value?.imageCount || 0}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="视频数量"
                value={stats.value?.videoCount || 0}
              />
            </Card>
          </Col>
        </Row>

        {/* 标签筛选 */}
        {tags.value.length > 0 && (
          <Card class="tags-card" title="标签筛选">
            {authorTags.value.length > 0 && (
              <div class="tag-group">
                <span class="tag-group-label">作者:</span>
                {authorTags.value.map(tag => (
                  <Tag
                    key={tag.id}
                    color={selectedTags.value.includes(tag.id) ? 'blue' : undefined}
                    onClick={() => {
                      const idx = selectedTags.value.indexOf(tag.id)
                      if (idx > -1) {
                        selectedTags.value.splice(idx, 1)
                      } else {
                        selectedTags.value.push(tag.id)
                      }
                    }}
                  >
                    {tag.name} ({tag.usageCount})
                  </Tag>
                ))}
              </div>
            )}
            {collectionTags.value.length > 0 && (
              <div class="tag-group">
                <span class="tag-group-label">合集:</span>
                {collectionTags.value.map(tag => (
                  <Tag
                    key={tag.id}
                    color={selectedTags.value.includes(tag.id) ? 'purple' : undefined}
                    onClick={() => {
                      const idx = selectedTags.value.indexOf(tag.id)
                      if (idx > -1) {
                        selectedTags.value.splice(idx, 1)
                      } else {
                        selectedTags.value.push(tag.id)
                      }
                    }}
                  >
                    {tag.name} ({tag.usageCount})
                  </Tag>
                ))}
              </div>
            )}
            {generalTags.value.length > 0 && (
              <div class="tag-group">
                <span class="tag-group-label">标签:</span>
                {generalTags.value.slice(0, 20).map(tag => (
                  <Tag
                    key={tag.id}
                    color={selectedTags.value.includes(tag.id) ? 'green' : undefined}
                    onClick={() => {
                      const idx = selectedTags.value.indexOf(tag.id)
                      if (idx > -1) {
                        selectedTags.value.splice(idx, 1)
                      } else {
                        selectedTags.value.push(tag.id)
                      }
                    }}
                  >
                    {tag.name}
                  </Tag>
                ))}
                {generalTags.value.length > 20 && (
                  <Tag>+{generalTags.value.length - 20} 更多</Tag>
                )}
              </div>
            )}
          </Card>
        )}

        {/* 表格 */}
        <Card class="table-card">
          {loading.value ? (
            <div class="loading-container">
              <Spin size="large" />
            </div>
          ) : libraries.value.length === 0 ? (
            <Empty description="暂无写真库，请先配置">
              <Button type="primary" onClick={openLibraryConfig}>配置写真库</Button>
            </Empty>
          ) : (
            <PhotoTable />
          )}
        </Card>
      </div>
    )
  }
})
