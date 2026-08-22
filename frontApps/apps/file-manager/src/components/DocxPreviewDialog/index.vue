<template>
  <Modal
    :open="dialog"
    :title="null"
    :width="isFullscreen ? '100vw' : '90vw'"
    :footer="null"
    :centered="true"
    :destroy-on-close="true"
    @cancel="closeDialog"
    class="docx-preview-modal"
  >
    <div class="preview-header">
      <div class="preview-title">
        <span class="file-type-label docx-label">DOCX</span>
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

    <div class="preview-content">
      <div v-if="loading" class="loading-container">
        <ice-spin size="large" />
        <div class="mt-2">正在加载文档...</div>
      </div>

      <ice-result
        v-else-if="error"
        status="error"
        title="无法加载文档"
      />

      <div v-else class="docx-content" v-html="htmlContent"></div>
    </div>

    <div class="preview-footer">
      <div class="footer-placeholder"></div>
      <div class="footer-actions">
        <Button type="primary" ghost @click="openWithSystem">
          用系统默认程序打开
        </Button>
        <Button @click="closeDialog">关闭</Button>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { CloseOutlined, FullscreenOutlined, FullscreenExitOutlined } from '@ant-design/icons-vue'
import { message } from '@pkg/ui'
import { fileApi } from '@/api'

interface Props {
  modelValue: boolean
  filePath?: string
  fileName?: string
}

const props = withDefaults(defineProps<Props>(), {
  filePath: '',
  fileName: ''
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const dialog = ref(props.modelValue)
const htmlContent = ref('')
const loading = ref(false)
const error = ref(false)
const isFullscreen = ref(true)

watch(() => props.modelValue, (newVal) => {
  dialog.value = newVal
  if (newVal) {
    loadDocx()
  }
})

watch(dialog, (newVal) => {
  emit('update:modelValue', newVal)
  if (!newVal) {
    htmlContent.value = ''
  }
})

async function loadDocx() {
  if (!props.filePath) return

  loading.value = true
  error.value = false

  try {
    const result = await fileApi.parseDocx(props.filePath)
    if (result.success) {
      htmlContent.value = result.html || ''
    } else {
      error.value = true
    }
  } catch (err) {
    console.error('Error loading docx:', err)
    error.value = true
  } finally {
    loading.value = false
  }
}

function openWithSystem() {
  fileApi.openWithSystem(props.filePath).catch(err => {
    console.error('Error opening file with system:', err)
    message.error('无法打开文件')
  })
}

function closeDialog() {
  dialog.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && dialog.value) {
    closeDialog()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})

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

.preview-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0;
  border-top: 1px solid var(--color-border-base);
}

.footer-placeholder {
  flex: 1;
}

.footer-actions {
  display: flex;
  gap: 8px;
}

.file-type-label {
  font-size: 18px;
  font-weight: 600;

  &.docx-label {
    color: var(--ice-color-primary);
  }
}

.loading-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 400px;
}
</style>
