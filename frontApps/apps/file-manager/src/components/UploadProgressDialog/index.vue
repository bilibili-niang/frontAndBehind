<template>
  <Modal
    :open="modelValue"
    :title="null"
    :width="450"
    :footer="null"
    centered
    :closable="progress >= 100 && currentIndex >= totalCount - 1"
    @cancel="handleCancel"
    class="upload-progress-modal"
  >
    <div class="upload-header">
      <FileOutlined />
      <span>正在上传</span>
      <span v-if="totalCount > 1" class="upload-count">
        ({{ currentIndex + 1 }} / {{ totalCount }})
      </span>
    </div>

    <div class="upload-body">
      <!-- 当前文件名 -->
      <div class="current-file">
        <FileTextOutlined />
        <span class="file-name">{{ fileName }}</span>
      </div>

      <!-- 当前文件进度 -->
      <ice-progress
        :percent="Math.round(progress)"
        :format="(percent: number) => `${percent}%`"
        :stroke-color="primaryColor"
        :trail-color="borderColor"
      />

      <!-- 当前文件信息 -->
      <div class="file-info">
        <span>{{ formatFileSize(uploadedBytes) }} / {{ formatFileSize(totalBytes) }}</span>
        <span v-if="speed > 0">{{ speed }} MB/s</span>
      </div>

      <!-- 多文件上传时显示总体进度 -->
      <template v-if="totalCount > 1">
        <ice-divider />

        <div class="overall-progress">
          <span class="overall-label">
            <FolderOutlined />
            总体进度
          </span>
          <ice-progress
            :percent="Math.round(overallProgress)"
            :format="(percent: number) => `${percent}%`"
            :stroke-color="'#52c41a'"
            :trail-color="borderColor"
            :size="'small'"
          />
        </div>

        <div class="overall-info">
          <span>已完成: {{ currentIndex }} / {{ totalCount }} 个文件</span>
          <span v-if="remainingTime > 0">剩余: {{ formatRemainingTime(remainingTime) }}</span>
        </div>
      </template>
    </div>

    <template #footer>
      <Button
        danger
        :disabled="progress >= 100 && currentIndex >= totalCount - 1"
        @click="handleCancel"
      >
        取消上传
      </Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { FileOutlined, FileTextOutlined, FolderOutlined } from '@ant-design/icons-vue'

interface Props {
  modelValue: boolean
  fileName: string
  progress: number
  uploadedBytes: number
  totalBytes: number
  speed: number
  currentIndex: number
  totalCount: number
  overallProgress: number
  remainingTime: number
}

withDefaults(defineProps<Props>(), {
  progress: 0,
  uploadedBytes: 0,
  totalBytes: 0,
  speed: 0,
  currentIndex: 0,
  totalCount: 1,
  overallProgress: 0,
  remainingTime: 0
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  cancel: []
}>()

// 读取 CSS 变量值
const primaryColor = computed(() => {
  return getComputedStyle(document.documentElement).getPropertyValue('--ice-color-primary').trim() || '#1890ff'
})

const borderColor = computed(() => {
  return getComputedStyle(document.documentElement).getPropertyValue('--color-border-base').trim() || '#f0f0f0'
})

function handleCancel() {
  emit('cancel')
}

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024
    i++
  }
  return `${bytes.toFixed(1)} ${units[i]}`
}

function formatRemainingTime(seconds: number): string {
  if (seconds <= 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}分${secs}秒`
}
</script>

<style scoped lang="scss">
.upload-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 500;
}

.upload-count {
  color: var(--color-text-disabled);
  font-weight: normal;
  font-size: 14px;
}

.upload-body {
  padding: 16px 0;
}

.current-file {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  color: var(--color-text-base);
}

.current-file .file-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-info,
.overall-info {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  color: var(--color-text-disabled);
  font-size: 12px;
}

.overall-progress {
  margin-top: 12px;
}

.overall-label {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  color: var(--color-text-secondary);
  font-size: 14px;
}
</style>
