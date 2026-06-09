<template>
  <div class="settings-container">
    <a-card class="settings-card" :bordered="false">
      <a-form layout="vertical">
        <!-- 索引排除规则 -->
        <div class="settings-section">
          <!-- 规则卡片 -->
          <ExcludeRuleCard
            :rules="excludeRules"
            :max-display="10"
            :on-add="openAddExcludeRuleDialog"
            :on-toggle-enabled="handleToggleEnabled"
            :on-delete="handleDeleteRule"
          />
        </div>

        <a-divider/>

        <div class="settings-section">
          <h3 class="settings-section-title">垃圾桶设置</h3>
          <div class="recycle-bin-row">
            <a-input
              v-model:value="config.paths.recycleBinPath"
              placeholder="请选择垃圾桶目录，例如 D:\\FileManagerRecycleBin"
              allow-clear
            />
            <Button @click="pickRecycleBinPath">选择目录</Button>
          </div>
          <p class="recycle-bin-help">删除文件时会移动到该目录；文件列表搜索会自动排除该目录。</p>
        </div>

        <a-divider/>

        <!-- 定时索引 -->
        <div class="settings-section">
          <h3 class="settings-section-title">定时索引</h3>

          <a-checkbox v-model:checked="enableSchedule">启用定时索引</a-checkbox>

          <a-select
            v-if="enableSchedule"
            v-model:value="config.indexing.schedule"
            class="schedule-select"
          >
            <a-select-option
              v-for="option in SCHEDULE_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </a-select-option>
          </a-select>
        </div>

        <a-divider/>

        <!-- 数据库配置 -->
        <div class="settings-section">
          <h3 class="settings-section-title">数据库配置</h3>
          <Button variant="outlined" @click="showConfigDialog = true">
            <template #icon>
              <Icon name="settings"/>
            </template>
            修改数据库配置
          </Button>

          <div class="db-maintenance-panel">
            <div class="db-maintenance-meta" v-if="databaseStats">
              <span>数据库文件：{{ databaseStats.fileSizeMB }} MB</span>
              <span>文件索引：{{ databaseStats.tableCounts.files || 0 }}</span>
              <span>内容索引：{{ databaseStats.tableCounts.file_contents || 0 }}</span>
              <span>搜索历史：{{ databaseStats.tableCounts.search_history || 0 }}</span>
            </div>
            <div class="db-maintenance-actions">
              <Button @click="refreshDatabaseStats">刷新统计</Button>
              <Button type="primary" :loading="databaseMaintaining" @click="runDatabaseMaintenance">
                清理历史并压缩数据库
              </Button>
            </div>
          </div>
        </div>

        <a-divider/>

        <!-- 索引操作 -->
        <div class="settings-section">
          <h3 class="settings-section-title">索引操作</h3>

          <div class="settings-actions">
            <Button type="primary" @click="openStartIndexDialog" :loading="indexing" :disabled="indexing">
              <template #icon>
                <Icon name="add"/>
              </template>
              开始索引
            </Button>

            <Button @click="stopIndex" :disabled="!indexing">
              <template #icon>
                <Icon name="close"/>
              </template>
              停止索引
            </Button>

            <Button danger @click="showClearIndexDialog = true" :disabled="indexing">
              <template #icon>
                <Icon name="delete"/>
              </template>
              清除所有索引
            </Button>
          </div>

          <!-- 索引进度显示 -->
          <a-card v-if="indexProgress.show" class="progress-card" :bordered="false">
            <a-progress
              :percent="indexProgress.percentage"
              :format="(percent: number) => `${Math.ceil(percent)}%`"
              :stroke-color="'#1976d2'"
            />
            <div class="progress-info">
              <div>当前文件: {{ indexProgress.currentFile }} / {{ indexProgress.totalFiles }}</div>
              <div class="text-truncate">正在索引: {{ indexProgress.currentPath }}</div>
            </div>
          </a-card>
        </div>

        <a-divider/>

        <!-- 索引信息 -->
        <div class="settings-section">
          <h3 class="settings-section-title">索引信息</h3>

          <a-descriptions :column="1" bordered size="small">
            <a-descriptions-item label="上次索引时间">{{ lastIndexedTime }}</a-descriptions-item>
            <a-descriptions-item label="索引文件总数">{{ indexedFileCount }}</a-descriptions-item>
          </a-descriptions>
        </div>

        <a-divider/>

        <!-- 文件打开方式配置 -->
        <div class="settings-section">
          <h3 class="settings-section-title">文件打开方式配置</h3>
          <Button variant="outlined" @click="showFileOpenConfigDialog = true">
            <template #icon>
              <Icon name="settings"/>
            </template>
            配置文件打开方式
          </Button>
        </div>
      </a-form>

      <div class="settings-footer">
        <Button type="primary" size="large" @click="saveSettings">保存设置</Button>
      </div>
    </a-card>

    <DatabaseConfigDialog v-model:open="showConfigDialog"/>

    <!-- 清除所有索引确认对话框 -->
    <Modal
      v-model:open="showClearIndexDialog"
      title="确认清除所有索引？"
      :footer="null"
      class="clear-index-modal"
    >
      <div class="reindex-warning">
        <p>此操作将：</p>
        <ul>
          <li>删除所有已索引的文件数据</li>
          <li>删除所有文件内容索引</li>
        </ul>
        <p>清除后如需重建索引，请手动点击「开始索引」。</p>
        <a-alert message="此操作不可恢复，确定要继续吗？" type="warning" show-icon/>
      </div>
      <div class="modal-actions">
        <Button @click="showClearIndexDialog = false">取消</Button>
        <Button danger type="primary" @click="clearIndex">确认清除</Button>
      </div>
    </Modal>

    <!-- 文件打开方式配置对话框 -->
    <Modal
      v-model:open="showFileOpenConfigDialog"
      title="文件打开方式配置"
      :width="800"
      :footer="null"
    >
      <a-table
        :data-source="fileOpenConfigs"
        :columns="FILE_OPEN_COLUMNS"
        :pagination="false"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'open_method'">
            <a-tag :color="record.open_method === 'internal' ? 'blue' : 'default'">
              {{ record.open_method === 'internal' ? '内部打开' : '系统默认' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'internal_viewer'">
            <span v-if="record.open_method === 'internal'">
              {{ record.internal_viewer ? (FILE_OPEN_VIEWER_LABELS[record.internal_viewer as keyof typeof FILE_OPEN_VIEWER_LABELS] || record.internal_viewer) : '-' }}
            </span>
            <span v-else class="text-gray">-</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-flex gap="small" align="center">
              <a-select
                v-model:value="record.open_method"
                class="file-open-select"
                @change="(val: string) => updateFileOpenConfig(record, val, record.internal_viewer)"
              >
                <a-select-option value="internal">内部打开</a-select-option>
                <a-select-option value="system">系统默认</a-select-option>
              </a-select>
              <a-select
                v-if="record.open_method === 'internal'"
                v-model:value="record.internal_viewer"
                class="file-open-select"
                @change="(val: string | null) => updateFileOpenConfig(record, record.open_method, val)"
              >
                <a-select-option
                  v-for="option in FILE_OPEN_VIEWER_OPTIONS"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </a-select-option>
              </a-select>
            </a-flex>
          </template>
        </template>
      </a-table>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { Button, message } from '@pkg/ui'
import { Icon } from '@pkg/ui'
import { useConfigStore, type Config } from '@/stores/config'
import DatabaseConfigDialog from '@/components/DatabaseConfigDialog/index.vue'
import { useIndexingStore } from '@/stores/indexing'
import ExcludeRuleCard from './components/ExcludeRuleCard/index.tsx'
import { configApi, fileApi } from '@/api'
import { openStartIndexDriveModal } from './startIndexDriveModal'
import { openDirectoryPicker } from '@/composables/useDirectoryPicker.tsx'
import { useCrud } from '@pkg/core'
import {
  SCHEDULE_OPTIONS,
  DATABASE_MAINTENANCE_LIMITS,
  FILE_OPEN_COLUMNS,
  FILE_OPEN_VIEWER_LABELS,
  FILE_OPEN_VIEWER_OPTIONS
} from '@/constants/settings'
import type {
  FileOpenConfig,
  LocalExcludeRule,
  ExcludeRuleFormPayload,
  DatabaseStats
} from '@/types/settings'
import {
  loadExcludeRules as fetchExcludeRules,
  addExcludeRule,
  updateExcludeRule,
  deleteExcludeRule,
  getAvailableDrives,
  loadFileOpenConfigs,
  updateFileOpenConfig as saveFileOpenConfig
} from '@/services/settings'

const configStore = useConfigStore()

const config = ref<Config>({
  mysql: {
    host: 'localhost',
    port: 3306,
    username: '',
    password: '',
    database: 'file_manager'
  },
  indexing: {
    excludeC: true,
    excludeNodeModules: true,
    lastIndexed: null,
    schedule: '0 2 * * *'
  },
  paths: {
    recycleBinPath: ''
  }
})

const enableSchedule = ref(false)
const showConfigDialog = ref(false)
const showClearIndexDialog = ref(false)
const showFileOpenConfigDialog = ref(false)
const databaseMaintaining = ref(false)

const databaseStats = ref<DatabaseStats | null>(null)

const indexingStore = useIndexingStore()

const indexing = computed(() => indexingStore.isIndexing)
const totalFiles = computed(() => indexingStore.totalFiles)
const indexedFileCount = computed(() => {
  return databaseStats.value?.tableCounts?.files || 0
})

const indexProgress = computed(() => ({
  show: indexingStore.isIndexing,
  percentage: indexingStore.progress,
  currentFile: indexingStore.currentFile,
  totalFiles: indexingStore.totalFiles,
  currentPath: indexingStore.currentPath
}))

const fileOpenConfigs = ref<FileOpenConfig[]>([])

const { onCreate: onCreateExcludeRule } = useCrud<ExcludeRuleFormPayload>({
  title: '排除规则',
  createTitle: '新增排除规则',
  width: 720,
  defaultValue() {
    return {
      rule_type: 'directory',
      pattern: '',
      description: '',
      is_regex: false
    }
  },
  schema: {
    type: 'object',
    properties: {
      rule_type: {
        title: '规则类型',
        type: 'string',
        required: true,
        widget: 'select',
        config: {
          placeholder: '请选择规则类型',
          options: [
            { label: '目录名', value: 'directory' },
            { label: '路径模式', value: 'path_pattern' }
          ]
        }
      },
      pattern: {
        title: '匹配模式',
        type: 'string',
        required: true,
        config: {
          placeholder: '如: node_modules 或 \\.log$'
        }
      },
      description: {
        title: '规则描述',
        type: 'string',
        config: {
          placeholder: '描述（可选）'
        }
      },
      is_regex: {
        title: '匹配选项',
        type: 'boolean',
        widget: 'switch',
        config: {
          checkedText: '正则',
          uncheckedText: '普通'
        }
      }
    },
    required: ['rule_type', 'pattern']
  } as any
})

const excludeRules = ref<LocalExcludeRule[]>([])

// 处理规则启用/禁用
const handleToggleEnabled = async (rule: LocalExcludeRule, enabled: boolean) => {
  const previous = rule.is_enabled
  rule.is_enabled = enabled
  try {
    await updateExcludeRule(rule.id, enabled)
    message.info('排除规则已更新；如需清理历史索引结果，请执行"强制重新索引"')
  } catch (error) {
    rule.is_enabled = previous
    console.error('Failed to update exclude rule:', error)
    message.error('更新规则失败')
  }
}

// 处理规则删除
const handleDeleteRule = async (id: number) => {
  try {
    await deleteExcludeRule(id)
    message.success('规则删除成功')
    message.info('规则变更不会自动清理历史索引；如需生效到存量数据，请执行"强制重新索引"')
    excludeRules.value = await fetchExcludeRules()
  } catch (error) {
    console.error('Failed to delete exclude rule:', error)
    message.error('删除规则失败')
  }
}

function openAddExcludeRuleDialog() {
  onCreateExcludeRule(async (value: ExcludeRuleFormPayload) => {
    try {
      await addExcludeRule(value)
      message.info('规则已新增；如需清理历史索引结果，请执行"强制重新索引"')
      excludeRules.value = await fetchExcludeRules()
      return { code: 200, data: value, msg: '规则添加成功' }
    } catch (error) {
      console.error('Failed to add exclude rule:', error)
      throw error as Error
    }
  })
}

const lastIndexedTime = computed(() => {
  const source = databaseStats.value?.lastIndexed || config.value.indexing.lastIndexed
  if (!source) return '从未索引'
  const date = new Date(source)
  if (Number.isNaN(date.getTime())) return String(source)
  return date.toLocaleString('zh-CN')
})

onMounted(async () => {
  await configStore.loadConfig()
  if (configStore.config) {
    config.value = { ...configStore.config }
    if (!config.value.paths) {
      config.value.paths = { recycleBinPath: '' }
    }
    enableSchedule.value = !!config.value.indexing.schedule
  }

  // 从数据库加载垃圾桶持久化配置并回显
  try {
    const res = await configApi.getRecycleBinConfig()
    if (res.success && res.config?.path) {
      if (!config.value.paths) {
        config.value.paths = { recycleBinPath: '' }
      }
      config.value.paths.recycleBinPath = res.config.path
    }
  } catch (error) {
    console.error('[Settings] 加载垃圾桶配置失败:', error)
  }

  // 调试输出移除：避免 Settings 页加载时刷屏控制台
  // 索引进度已通过 WebSocket 实时推送，无需 HTTP 初始检查
  // 调试输出移除

  await loadFileCount()
  try {
    excludeRules.value = await fetchExcludeRules()
  } catch (error) {
    console.error('Failed to load exclude rules:', error)
    message.error('加载排除规则失败')
  }
  await refreshDatabaseStats()
})

async function stopIndex() {
  try {
    await indexingStore.stopIndexing()
    // 调试输出移除
    message.info('索引已停止')
  } catch (error) {
    console.error('Stop index failed:', error)
    message.error('停止索引失败：' + (error as Error).message)
  }
}

async function clearIndex() {
  showClearIndexDialog.value = false

  try {
    await indexingStore.clearIndex()
    message.success('索引数据已清除')

    // 刷新数据库统计
    await refreshDatabaseStats()
  } catch (error) {
    console.error('Clear index failed:', error)
    message.error('清除索引失败：' + (error as Error).message)
  }
}

async function saveSettings() {
  try {
    if (!enableSchedule.value) {
      config.value.indexing.schedule = ''
    }
    const plainConfig = JSON.parse(JSON.stringify(config.value))
    await configStore.saveConfig(plainConfig)

    // 同步保存垃圾桶目录到数据库持久化配置
    const recycleBinPath = config.value.paths?.recycleBinPath || ''
    await configApi.saveRecycleBinConfig(recycleBinPath)

    message.success('设置已保存！')
  } catch (error) {
    console.error('Save settings failed:', error)
    message.error('保存设置失败：' + (error as Error).message)
  }
}

async function pickRecycleBinPath() {
  try {
    const result = await openDirectoryPicker({
      title: '选择垃圾桶目录',
      alertMessage: '请选择一个目录作为垃圾桶，删除的文件将移动到该目录',
      multiple: false,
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
      if (!config.value.paths) {
        config.value.paths = { recycleBinPath: '' }
      }
      config.value.paths.recycleBinPath = result.paths[0]
    }
  } catch (error) {
    console.error('[Settings] 选择垃圾桶目录失败:', error)
    message.error('选择目录失败')
  }
}

async function loadFileCount() {
  try {
    await indexingStore.refreshFileCounts()
    // 调试输出移除
  } catch (error) {
    console.error('[Settings] 获取文件总数失败:', error)
  }
}

async function refreshDatabaseStats() {
  try {
    const response = await configApi.getDatabaseStats()
    if (response.success) {
      databaseStats.value = response.stats
    }
  } catch (error) {
    console.error('[Settings] 获取数据库统计失败:', error)
  }
}

async function openStartIndexDialog() {
  await openStartIndexDriveModal({
    loadRootDirectories: async () => {
      const res = await fileApi.getDirectoryTree('')
      return res?.data?.nodes || []
    },
    loadDirectoryChildren: async (parent: string) => {
      const res = await fileApi.getDirectoryTree(parent)
      return res?.data?.nodes || []
    },
    onConfirm: async (paths: string[]) => {
      await indexingStore.startIndexing(paths)
      message.success(`已开始索引：${paths.join('、')}`)
    }
  })
}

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

async function updateFileOpenConfig(
  item: FileOpenConfig,
  openMethod: FileOpenConfig['open_method'],
  internalViewer: FileOpenConfig['internal_viewer']
) {
  try {
    await saveFileOpenConfig(item, openMethod, internalViewer)
    message.success('配置已更新')
    fileOpenConfigs.value = await loadFileOpenConfigs()
  } catch (error) {
    console.error('[Settings] 更新配置失败:', error)
    message.error('更新配置失败')
  }
}

watch(showFileOpenConfigDialog, (newVal) => {
  if (newVal) {
    loadFileOpenConfigs()
      .then((configs) => {
        fileOpenConfigs.value = configs
      })
      .catch((error) => {
        console.error('[Settings] 获取文件打开配置失败:', error)
      })
  }
})
</script>

<style lang="scss" scoped>
@import "./index.scss";
</style>
