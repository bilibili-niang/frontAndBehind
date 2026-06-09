<template>
  <div class="clipboard-container">
    <div class="clipboard-header">
      <div class="d-flex align-center gap-2">
        <a-tag :color="isListening ? 'success' : 'default'">
          <template #icon>
            <span v-if="isListening" class="recording-dot"></span>
          </template>
          {{ isListening ? '监控中' : '已暂停' }}
        </a-tag>
        <Button
          v-if="history.length > 0"
          type="text"
          danger
          @click="showClearDialog = true"
        >
          <template #icon>
            <DeleteOutlined />
          </template>
          清空
        </Button>
      </div>
    </div>

    <div v-if="history.length === 0" class="text-center py-12">
      <SnippetsOutlined class="empty-icon" />
      <p class="empty-title">暂无剪贴板历史</p>
      <p class="empty-desc">复制内容后会自动记录到这里</p>
    </div>

    <ClipboardTable v-else />

    <!-- 清空确认对话框 -->
    <Modal
      v-model:open="showClearDialog"
      title="确认清空"
      :footer="null"
    >
      <p>确定要清空所有剪贴板历史记录吗？</p>
      <div class="text-right">
        <Button @click="showClearDialog = false">取消</Button>
        <Button danger type="primary" @click="handleClear">确定</Button>
      </div>
    </Modal>

    <!-- 图片预览对话框 -->
    <Modal
      v-model:open="showImagePreview"
      title="图片预览"
      :footer="null"
      :width="900"
    >
      <div class="text-center">
        <img :src="previewImageUrl" alt="Preview" class="preview-image" />
      </div>
    </Modal>

    <!-- 文本预览对话框 -->
    <Modal
      v-model:open="showTextPreview"
      title="文本预览"
      @ok="copyPreviewText"
      ok-text="复制"
      :width="700"
    >
      <pre class="text-previewer">{{ previewTextContent }}</pre>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  DeleteOutlined,
  SnippetsOutlined
} from '@ant-design/icons-vue'
import { message } from '@pkg/ui'
import { useClipboardStore, type ClipboardItem } from '@/stores/clipboard'
import { createClipboardTable } from './tableConfig'

const clipboardStore = useClipboardStore()

const history = computed(() => clipboardStore.history)
const isListening = computed(() => clipboardStore.isListening)

const { Table: ClipboardTable } = createClipboardTable({
  data: () => history.value,
  onRowClick: (item: ClipboardItem) => handlePreview(item),
  onCopy: (item: ClipboardItem) => handleCopy(item),
  onRemove: (id: string) => handleRemove(id)
})

const showClearDialog = ref(false)
const showImagePreview = ref(false)
const showTextPreview = ref(false)
const previewImageUrl = ref('')
const previewTextContent = ref('')

async function handleCopy(item: ClipboardItem) {
  if (item.type === 'text') {
    const success = await clipboardStore.copyToClipboard(item.content)
    if (success) {
      message.success('已复制到剪贴板')
    }
  } else if (item.type === 'files') {
    message.info('文件复制功能暂不支持')
  }
}

function handleRemove(id: string) {
  clipboardStore.removeItem(id)
}

function handleClear() {
  clipboardStore.clearHistory()
  showClearDialog.value = false
}

function handlePreview(item: ClipboardItem) {
  if (item.type === 'image') {
    previewImageUrl.value = item.content
    showImagePreview.value = true
  } else if (item.type === 'text') {
    previewTextContent.value = item.content
    showTextPreview.value = true
  }
}

async function copyPreviewText() {
  try {
    await navigator.clipboard.writeText(previewTextContent.value)
    showTextPreview.value = false
    message.success('已复制到剪贴板')
  } catch (e) {
    console.error('Copy failed:', e)
  }
}

onMounted(() => {
  clipboardStore.init()
})
</script>

<style scoped lang="scss">
.clipboard-container {
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 0;
}

.clipboard-header {
  margin-bottom: 16px;
}

.empty-icon {
  font-size: 64px;
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  margin-bottom: 16px;
}

.empty-title {
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  font-size: 16px;
}

.empty-desc {
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  font-size: 12px;
}

.text-right {
  text-align: right;
}

.text-center {
  text-align: center;
}

.preview-image {
  max-width: 100%;
  max-height: 80vh;
}

.d-flex {
  display: flex;
}

.align-center {
  align-items: center;
}

.gap-2 {
  gap: 8px;
}

.recording-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  background: #52c41a;
  border-radius: 50%;
  margin-right: 4px;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.text-previewer {
  white-space: pre-wrap;
  word-break: break-all;
  font-family: inherit;
  font-size: 14px;
  line-height: 1.6;
  margin: 0;
  max-height: 60vh;
  overflow-y: auto;
}
</style>
