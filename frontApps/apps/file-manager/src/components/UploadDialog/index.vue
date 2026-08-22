<template>
  <Modal
    :open="modelValue"
    title="上传文件"
    :width="500"
    centered
    @cancel="handleCancel"
    class="upload-modal"
  >
    <div class="upload-content">
      <ice-upload
        v-model:file-list="fileList"
        :before-upload="handleBeforeUpload"
        :show-upload-list="false"
        accept="*"
      >
        <Button>
          <UploadOutlined />
          选择文件
        </Button>
      </ice-upload>

      <div v-if="selectedFile" class="selected-file">
        <FileTextOutlined />
        <span class="file-name">{{ selectedFile.name }}</span>
        <span class="file-size">({{ formatSize(selectedFile.size) }})</span>
      </div>
    </div>

    <template #footer>
      <Button @click="handleCancel">取消</Button>
      <Button
        type="primary"
        :disabled="!selectedFile || uploading"
        :loading="uploading"
        @click="handleUpload"
      >
        立即上传
      </Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { UploadOutlined, FileTextOutlined } from '@ant-design/icons-vue'
import type { UploadProps } from '@pkg/ui'

interface Props {
  modelValue: boolean
  uploading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  uploading: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  upload: [file: File]
  cancel: []
}>()

const fileList = ref<UploadProps['fileList']>([])
const selectedFile = ref<File | null>(null)

watch(() => props.modelValue, (val) => {
  if (val) {
    fileList.value = []
    selectedFile.value = null
  }
})

const handleBeforeUpload: UploadProps['beforeUpload'] = (file: UploadProps['fileList'] extends (infer T)[] ? T : never) => {
  selectedFile.value = file as File
  if (!props.uploading) {
    emit('upload', selectedFile.value)
  }
  return false
}

function handleUpload() {
  if (selectedFile.value) {
    emit('upload', selectedFile.value)
  }
}

function handleCancel() {
  emit('cancel')
  emit('update:modelValue', false)
  fileList.value = []
  selectedFile.value = null
}

function formatSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024
    i++
  }
  return `${bytes.toFixed(1)} ${units[i]}`
}
</script>

<style scoped lang="scss">
.upload-content {
  padding: 16px 0;
}

.selected-file {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  padding: 12px;
  background: var(--ice-color-bg-200);
  border-radius: var(--radius-sm);
}

.selected-file .file-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selected-file .file-size {
  color: var(--color-text-disabled);
  font-size: 12px;
}
</style>
