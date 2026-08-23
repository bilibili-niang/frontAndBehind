<template>
  <ice-modal
    :open="open"
    title="导入 API 文档"
    @ok="handleOk"
    @cancel="handleCancel"
    :confirmLoading="confirmLoading"
  >
    <ice-form layout="vertical">
      <ice-form-item label="服务名称">
        <ice-input
          :value="form.name"
          placeholder="例如：级联服务"
          @update:value="updateName"
        />
      </ice-form-item>

      <ice-form-item label="选择文件">
        <ice-upload
          multiple
          accept=".json,application/json"
          :before-upload="handleFileChange"
          :showUploadList="false"
        >
          <Button>
            <template #icon>
              <UploadOutlined />
            </template>
            选择 JSON 文件
          </Button>
        </ice-upload>
        <div v-if="files.length" class="import-file-list">
          <div
            v-for="file in files"
            :key="file.fileName"
            class="import-file-item"
          >
            <div class="import-file-info">
              <strong>{{ file.fileName }}</strong>
              <span v-if="file.error" class="import-file-error">{{
                file.error
              }}</span>
              <span v-else
                >{{ file.title }} | 版本: {{ file.version }} | 接口数量:
                {{ file.pathCount }}</span
              >
            </div>
            <Button
              type="text"
              size="small"
              :disabled="isImporting"
              @click="removeFile(file.fileName)"
            >
              <CloseOutlined />
            </Button>
          </div>
        </div>
      </ice-form-item>

      <ice-alert
        v-if="error"
        type="error"
        show-icon
        class="mt-2"
        :message="error"
      />
    </ice-form>
  </ice-modal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { Button, message } from '@pkg/ui'
import { UploadOutlined, CloseOutlined } from '@ant-design/icons-vue'
import { configApi } from '@/api'

interface ImportFile {
  fileName: string
  openapiData: string | null
  title: string
  version: string
  pathCount: number
  error: string
}

const props = defineProps<{
  open: boolean
  confirmLoading: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [name: string, files: ImportFile[]]
}>()

const form = ref({ name: '' })
const files = ref<ImportFile[]>([])
const isImporting = ref(false)
const error = ref('')

watch(() => props.open, (value) => {
  if (!value) {
    reset()
  }
})

function reset() {
  form.value = { name: '' }
  files.value = []
  isImporting.value = false
  error.value = ''
}

function updateName(value: string) {
  form.value.name = value
}

function handleFileChange(file: any) {
  const fileName = file.name as string
  if (files.value.some((item) => item.fileName === fileName)) return false

  const importFile: ImportFile = {
    fileName,
    openapiData: null,
    title: '',
    version: '',
    pathCount: 0,
    error: ''
  }
  files.value.push(importFile)

  const reader = new FileReader()
  reader.onload = (e) => {
    try {
      const content = e.target?.result as string
      const json = JSON.parse(content)
      if (!json.openapi && !json.swagger) {
        importFile.error = '无效的 OpenAPI 文档格式'
        return
      }
      importFile.openapiData = content
      importFile.title = json.info?.title || '未命名'
      importFile.version = json.info?.version || '未知版本'
      importFile.pathCount = Object.keys(json.paths || {}).length
      if (
        files.value.length === 1 &&
        !form.value.name &&
        json.info?.title
      ) {
        form.value.name = json.info.title
      }
    } catch {
      importFile.error = 'JSON 解析失败'
    }
  }
  reader.readAsText(file)
  return false
}

function removeFile(fileName: string) {
  files.value = files.value.filter((file) => file.fileName !== fileName)
}

async function handleOk() {
  const validFiles = files.value.filter((file) => file.openapiData && !file.error)
  if (!validFiles.length) {
    error.value = '请至少选择一个有效的 OpenAPI JSON 文件'
    return
  }
  if (files.value.length === 1 && !form.value.name.trim()) {
    error.value = '请输入服务名称'
    return
  }

  isImporting.value = true
  error.value = ''
  try {
    for (const file of validFiles) {
      await configApi.addApiDoc({
        name: form.value.name.trim() || file.title,
        source_file: file.fileName,
        openapi_data: file.openapiData
      })
    }
    message.success(`成功导入 ${validFiles.length} 个文档`)
    emit('update:open', false)
    emit('submit', form.value.name.trim() || validFiles[0].title, validFiles)
  } catch {
    message.error('导入失败')
  } finally {
    isImporting.value = false
  }
}

function handleCancel() {
  emit('update:open', false)
}
</script>

<style scoped lang="scss">
.import-file-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  max-height: 240px;
  overflow-y: auto;
}

.import-file-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  background: var(--ice-color-bg-200);
}

.import-file-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.import-file-info strong {
  overflow: hidden;
  color: var(--color-text-base);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-file-error {
  color: var(--ice-color-error);
}

.mt-2 {
  margin-top: 8px;
}
</style>
