import './index.scss'
import { defineComponent, ref, computed, onMounted, watch } from 'vue'
import { Card, Descriptions, DescriptionsItem, Divider, Select, SelectOption, Table, TableColumnType, Tag, Flex, Button, message } from '@pkg/ui'
import { Icon } from '@pkg/ui'
import { ensureExtendedThemeStyles } from '@/styles/global-styles'
import { useConfigStore } from '@/stores/config'
import { useIndexingStore } from '@/stores/indexing'
import { configApi } from '@/api'
import DatabaseConfigDialog from '@/components/DatabaseConfigDialog/index.vue'
import RecycleBinConfigContent from './components/RecycleBinConfigContent/index.tsx'
import {
  DATABASE_MAINTENANCE_LIMITS,
  FILE_OPEN_COLUMNS,
  FILE_OPEN_VIEWER_LABELS,
  FILE_OPEN_VIEWER_OPTIONS
} from '@/constants/settings'
import type { FileOpenConfig, DatabaseStats } from '@/types/settings'
import {
  loadFileOpenConfigs,
  updateFileOpenConfig as saveFileOpenConfig
} from '@/services/settings'

export default defineComponent({
  name: 'SettingsPage',
  setup() {
    const configStore = useConfigStore()
    const indexingStore = useIndexingStore()

    // 配置状态
    const config = ref({
      mysql: { host: 'localhost', port: 3306, username: '', password: '', database: 'file_manager' },
      indexing: { excludeC: true, excludeNodeModules: true, lastIndexed: null as string | null },
      paths: { recycleBinPath: '' }
    })

    const showConfigDialog = ref(false)
    // Deprecated: 手动索引功能已移除
    // const showClearIndexDialog = ref(false)
    const showFileOpenConfigDialog = ref(false)
    const databaseMaintaining = ref(false)
    const databaseStats = ref<DatabaseStats | null>(null)

    // 文件统计（来自 Everything）
    const indexedFileCount = computed(() => indexingStore.fileCounts.all || 0)

    const lastIndexedTime = computed(() => {
      return '实时索引 (Everything)'
    })

    // 文件打开配置
    const fileOpenConfigs = ref<FileOpenConfig[]>([])

    // 生命周期
    onMounted(async () => {
      await ensureExtendedThemeStyles()
      await configStore.loadConfig()
      if (configStore.config) {
        config.value = { ...configStore.config }
        if (!config.value.paths) config.value.paths = { recycleBinPath: '' }
      }

      await loadFileCount()
      await refreshDatabaseStats()
    })

    // 文件打开配置弹窗
    watch(showFileOpenConfigDialog, (newVal) => {
      if (newVal) {
        loadFileOpenConfigs()
          .then((configs) => { fileOpenConfigs.value = configs })
          .catch((error) => { console.error('[Settings] 获取文件打开配置失败:', error) })
      }
    })

    // 方法
    async function loadFileCount() {
      try {
        await indexingStore.refreshFileCounts()
      } catch (error) {
        console.error('[Settings] 获取文件总数失败:', error)
      }
    }

    async function refreshDatabaseStats() {
      try {
        const response = await configApi.getDatabaseStats()
        if (response.success) databaseStats.value = response.stats
      } catch (error) {
        console.error('[Settings] 获取数据库统计失败:', error)
      }
    }

    // Deprecated: 手动索引功能已移除
    // async function stopIndex() {
    //   try {
    //     await indexingStore.stopIndexing()
    //     message.info('索引已停止')
    //   } catch (error) {
    //     console.error('Stop index failed:', error)
    //     message.error('停止索引失败：' + (error as Error).message)
    //   }
    // }

    // async function clearIndex() {
    //   try {
    //     await indexingStore.clearIndex()
    //     message.success('索引数据已清除')
    //     await refreshDatabaseStats()
    //   } catch (error) {
    //     console.error('Clear index failed:', error)
    //     message.error('清除索引失败：' + (error as Error).message)
    //   }
    // }

    async function saveSettings() {
      try {
        const plainConfig = JSON.parse(JSON.stringify(config.value))
        await configStore.saveConfig(plainConfig)
        message.success('设置已保存！')
      } catch (error) {
        console.error('Save settings failed:', error)
        message.error('保存设置失败：' + (error as Error).message)
      }
    }

    // Deprecated: 手动索引功能已移除
    // async function openStartIndexDialog() {
    //   await openStartIndexDriveModal({
    //     onConfirm: async (paths: string[]) => {
    //       await indexingStore.startIndexing(paths)
    //       message.success(`已开始索引：${paths.join('、')}`)
    //     }
    //   })
    // }

    async function runDatabaseMaintenance() {
      try {
        databaseMaintaining.value = true
        const response = await configApi.maintainDatabase(DATABASE_MAINTENANCE_LIMITS)
        if (response.success) {
          const { removedRows, beforeSizeMB, afterSizeMB } = response.result
          message.success(`清理完成：删除 ${removedRows} 条记录，${beforeSizeMB}MB -> ${afterSizeMB}MB`)
          await refreshDatabaseStats()
        }
      } catch (error) {
        console.error('[Settings] 数据库维护失败:', error)
        message.error('数据库维护失败')
      } finally {
        databaseMaintaining.value = false
      }
    }

    async function handleFileOpenConfigChange(item: FileOpenConfig, openMethod: FileOpenConfig['open_method'], internalViewer: FileOpenConfig['internal_viewer']) {
      try {
        await saveFileOpenConfig(item, openMethod, internalViewer)
        message.success('配置已更新')
        fileOpenConfigs.value = await loadFileOpenConfigs()
      } catch (error) {
        console.error('[Settings] 更新配置失败:', error)
        message.error('更新配置失败')
      }
    }

    return () => (
      <div class="settings-container">
        <Card class="settings-card" bordered={false}>
          {/* 垃圾桶设置 */}
          <div class="settings-section">
            <h3 class="settings-section-title">垃圾桶设置</h3>
            <RecycleBinConfigContent v-model={config.value.paths.recycleBinPath} />
          </div>

          <Divider />

          {/* 数据统计 */}
          <div class="settings-section">
            <h3 class="settings-section-title">数据统计</h3>
            <Descriptions column={2} bordered size="small">
              <DescriptionsItem label="索引方式">Everything 实时索引</DescriptionsItem>
              <DescriptionsItem label="文件总数">{indexedFileCount.value}</DescriptionsItem>
              <DescriptionsItem label="搜索历史">{databaseStats.value?.tableCounts?.search_history || 0} 条</DescriptionsItem>
              <DescriptionsItem label="数据库大小">{databaseStats.value?.fileSizeMB || 0} MB</DescriptionsItem>
            </Descriptions>
            <div class="db-maintenance-actions" style="margin-top: 12px;">
              <Button onClick={refreshDatabaseStats}>刷新统计</Button>
              <Button danger loading={databaseMaintaining.value} onClick={runDatabaseMaintenance}>
                清理搜索历史
              </Button>
            </div>
          </div>

          <Divider />

          {/* 文件打开方式配置 */}
          <div class="settings-section">
            <h3 class="settings-section-title">文件打开方式配置</h3>
            <Button variant="outlined" onClick={() => { showFileOpenConfigDialog.value = true }}>
              <Icon name="settings" />
              配置文件打开方式
            </Button>
          </div>

          {/* 底部保存按钮 */}
          <div class="settings-footer">
            <Button type="primary" size="large" onClick={saveSettings}>保存设置</Button>
          </div>
        </Card>

        {/* 数据库配置弹窗 */}
        <DatabaseConfigDialog v-model:open={showConfigDialog.value} />

        {/* Deprecated: 清除索引确认弹窗已移除 */}

        {/* 文件打开方式配置弹窗 */}
        {showFileOpenConfigDialog.value && (
          <div class="file-open-modal">
            <Table
              dataSource={fileOpenConfigs.value}
              columns={FILE_OPEN_COLUMNS}
              pagination={false}
              size="small"
            >
              {{
                bodyCell: ({ column, record }: { column: TableColumnType; record: FileOpenConfig }) => {
                  if (column.key === 'open_method') {
                    return <Tag color={record.open_method === 'internal' ? 'blue' : 'default'}>
                      {record.open_method === 'internal' ? '内部打开' : '系统默认'}
                    </Tag>
                  }
                  if (column.key === 'internal_viewer') {
                    if (record.open_method === 'internal') {
                      return <span>{FILE_OPEN_VIEWER_LABELS[record.internal_viewer as keyof typeof FILE_OPEN_VIEWER_LABELS] || record.internal_viewer || '-'}</span>
                    }
                    return <span class="text-gray">-</span>
                  }
                  if (column.key === 'actions') {
                    return (
                      <Flex gap="small" align="center">
                        <Select
                          value={record.open_method}
                          class="file-open-select"
                          onChange={(val: string) => handleFileOpenConfigChange(record, val as FileOpenConfig['open_method'], record.internal_viewer)}
                        >
                          <SelectOption value="internal">内部打开</SelectOption>
                          <SelectOption value="system">系统默认</SelectOption>
                        </Select>
                        {record.open_method === 'internal' && (
                          <Select
                            value={record.internal_viewer}
                            class="file-open-select"
                            onChange={(val: string | null) => handleFileOpenConfigChange(record, record.open_method, val)}
                          >
                            {FILE_OPEN_VIEWER_OPTIONS.map((option) => (
                              <SelectOption key={option.value} value={option.value}>{option.label}</SelectOption>
                            ))}
                          </Select>
                        )}
                      </Flex>
                    )
                  }
                  return null
                }
              }}
            </Table>
          </div>
        )}
      </div>
    )
  }
})
