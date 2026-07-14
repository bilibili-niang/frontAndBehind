import './index.scss'
import { defineComponent, ref, computed, onMounted, watch } from 'vue'
import { Card, Divider, Select, SelectOption, Table, TableColumnType, Tag, Flex, Button, message } from '@pkg/ui'
import { Icon } from '@pkg/ui'
import { ensureExtendedThemeStyles } from '@/styles/global-styles'
import { useConfigStore } from '@/stores/config'
import { useIndexingStore } from '@/stores/indexing'
import { configApi } from '@/api'
import DatabaseConfigDialog from '@/components/DatabaseConfigDialog/index.vue'
import RecycleBinConfigContent from './components/RecycleBinConfigContent/index.tsx'
import {
  FILE_OPEN_COLUMNS,
  FILE_OPEN_VIEWER_LABELS,
  FILE_OPEN_VIEWER_OPTIONS
} from '@/constants/settings'
import type { FileOpenConfig } from '@/types/settings'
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
    const showFileOpenConfigDialog = ref(false)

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

    // Deprecated: 手动索引功能已移除
    // async function stopIndex() { ... }
    // async function clearIndex() { ... }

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
