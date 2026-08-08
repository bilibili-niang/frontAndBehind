<template>
  <Modal
    :open="dialog"
    :title="null"
    :width="isFullscreen ? '100vw' : '90vw'"
    :footer="null"
    :centered="true"
    :destroy-on-close="true"
    @cancel="closeDialog"
    class="file-editor-modal"
  >
    <div class="preview-header">
      <div class="preview-title">
        <span style="color: #faad14; font-size: 18px;">TXT</span>
        <span class="file-name">{{ fileName }}</span>
      </div>
      <div class="preview-actions">
        <Button type="text" @click="toggleFullscreen">
          <template #icon>
            <FullscreenOutlined v-if="!isFullscreen" />
            <FullscreenExitOutlined v-else />
          </template>
        </Button>
        <Button type="text" @click="closeDialog">
          <template #icon>
            <CloseOutlined />
          </template>
        </Button>
      </div>
    </div>
    <div class="preview-subtitle">{{ filePath }}</div>

    <div class="editor-content">
      <MonacoEditor
        ref="editorRef"
        v-model="fileContent"
        :language="fileLanguage"
        :theme="editorTheme"
        :read-only="isReadOnly"
        class="monaco-editor-wrapper"
      />
    </div>

    <div class="preview-footer">
      <Button @click="closeDialog">关闭</Button>
      <Button type="primary" @click="saveFile" :disabled="isReadOnly">保存</Button>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { CloseOutlined, FullscreenOutlined, FullscreenExitOutlined } from '@ant-design/icons-vue'
import MonacoEditor from '@/components/MonacoEditor/index.vue'

interface Props {
  modelValue: boolean
  filePath?: string
  fileName?: string
  fileContent?: string
}

const props = withDefaults(defineProps<Props>(), {
  filePath: '',
  fileName: '',
  fileContent: ''
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'save': [content: string]
}>()

const dialog = ref(props.modelValue)
const editorRef = ref<InstanceType<typeof MonacoEditor>>()
const fileContent = ref(props.fileContent)
const editorTheme = ref('vs-dark')
const isReadOnly = ref(false)
const isFullscreen = ref(true)

const fileLanguage = computed(() => {
  const ext = props.fileName.split('.').pop()?.toLowerCase() || ''
  const languageMap: Record<string, string> = {
    'js': 'javascript',
    'ts': 'typescript',
    'vue': 'html',
    'html': 'html',
    'css': 'css',
    'json': 'json',
    'py': 'python',
    'java': 'java',
    'c': 'c',
    'cpp': 'cpp',
    'h': 'c',
    'hpp': 'cpp',
    'cs': 'csharp',
    'go': 'go',
    'rs': 'rust',
    'php': 'php',
    'rb': 'ruby',
    'swift': 'swift',
    'kt': 'kotlin',
    'scala': 'scala',
    'r': 'r',
    'sql': 'sql',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'md': 'markdown',
    'sh': 'shell',
    'bash': 'shell',
    'ps1': 'powershell',
    'txt': 'plaintext'
  }
  return languageMap[ext] || 'plaintext'
})

watch(() => props.modelValue, (newVal) => {
  dialog.value = newVal
  if (newVal) {
    fileContent.value = props.fileContent
  }
})

watch(dialog, (newVal) => {
  emit('update:modelValue', newVal)
})

watch(() => props.fileContent, (newVal) => {
  fileContent.value = newVal
})

function closeDialog() {
  dialog.value = false
  isFullscreen.value = false
}

function saveFile() {
  emit('save', fileContent.value)
  closeDialog()
}

function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value
}
</script>

<style scoped lang="scss">
@import './index.scss';

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.preview-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.file-name {
  font-weight: 500;
}

.preview-actions {
  display: flex;
  gap: 4px;
}

.editor-content {
  min-height: 400px;
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.monaco-editor-wrapper {
  width: 100%;
  height: 500px;
}

.preview-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--color-border-base);
}
</style>
