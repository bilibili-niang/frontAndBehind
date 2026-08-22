<template>
  <Modal
    :open="dialogVisible"
    :title="null"
    :width="isFullscreen ? '100vw' : 1200"
    :footer="null"
    :centered="true"
    :destroy-on-close="true"
    @cancel="close"
    class="pdf-preview-modal"
  >
    <template #title>
      <div class="preview-header">
        <div class="preview-title">
          <span class="file-type-label pdf-label">PDF</span>
          <span class="file-name">{{ fileName }}</span>
        </div>
        <div class="preview-actions">
          <Button type="text" @click="toggleFullscreen">
            <template #icon>
              <FullscreenOutlined v-if="!isFullscreen" />
              <FullscreenExitOutlined v-else />
            </template>
          </Button>
          <Button type="text" @click="close">
            <template #icon>
              <CloseOutlined />
            </template>
          </Button>
        </div>
      </div>
    </template>

    <div class="preview-subtitle">{{ filePath }}</div>

    <div class="preview-content">
      <div class="pdf-container">
        <div v-if="!error" class="pdf-viewer" ref="pdfContainer">
          <canvas
            v-for="pageNum in totalPages"
            :key="pageNum"
            :ref="el => setPageRef(el, pageNum)"
            class="pdf-page"
          ></canvas>
        </div>

        <div v-if="loading" class="loading-container">
          <ice-spin size="large" />
          <div class="loading-text">正在加载 PDF...</div>
        </div>

        <ice-result
          v-if="error"
          status="error"
          title="无法加载 PDF 文件"
          :sub-title="error"
        />
      </div>
    </div>

    <div class="preview-footer">
      <div class="footer-actions">
        <Button
          :disabled="currentPage <= 1"
          @click="prevPage"
        >
          <template #icon>
            <LeftOutlined />
          </template>
        </Button>
        <span class="page-info">{{ currentPage }} / {{ totalPages }}</span>
        <Button
          :disabled="currentPage >= totalPages"
          @click="nextPage"
        >
          <template #icon>
            <RightOutlined />
          </template>
        </Button>
      </div>
      <div class="footer-actions">
        <Button type="primary" ghost @click="openInNewWindow">
          在新窗口打开
        </Button>
        <Button @click="close">关闭</Button>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import {
  CloseOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  LeftOutlined,
  RightOutlined
} from '@ant-design/icons-vue'
import * as pdfjsLib from 'pdfjs-dist'
import { fileApi } from '@/api'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.js',
  import.meta.url
).toString()

const props = defineProps<{
  modelValue: boolean
  filePath: string
  fileName: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const isFullscreen = ref(true)
const pdfContainer = ref<HTMLDivElement>()
const pageRefs = ref<Map<number, HTMLCanvasElement>>(new Map())
const loading = ref(true)
const error = ref('')
const currentPage = ref(1)
const totalPages = ref(0)
const pdfDoc = ref<any>(null)

const fileUrl = computed(() => {
  if (!props.filePath) return ''
  return fileApi.getMediaUrl(props.filePath)
})

function setPageRef(el: any, pageNum: number) {
  if (el) {
    pageRefs.value.set(pageNum, el)
  }
}

async function renderPage(pageNum: number) {
  if (!pdfDoc.value || !pageRefs.value.has(pageNum)) return

  const page = await pdfDoc.value.getPage(pageNum)
  const canvas = pageRefs.value.get(pageNum)!
  const context = canvas.getContext('2d')

  if (!context) return

  const containerWidth = pdfContainer.value
    ? pdfContainer.value.clientWidth - 60
    : 800

  const unscaledViewport = page.getViewport({ scale: 1 })
  const maxScale = containerWidth / unscaledViewport.width
  const scale = Math.min(Math.max(maxScale, 0.5), 2)

  const viewport = page.getViewport({ scale })

  canvas.height = viewport.height
  canvas.width = viewport.width

  const renderContext = {
    canvasContext: context,
    viewport: viewport
  }

  await page.render(renderContext).promise
}

async function loadPdf() {
  if (!fileUrl.value) return

  loading.value = true
  error.value = ''

  try {
    const loadingTask = pdfjsLib.getDocument(fileUrl.value)
    pdfDoc.value = await loadingTask.promise
    totalPages.value = pdfDoc.value.numPages
    currentPage.value = 1

    await nextTick()
    for (let i = 1; i <= totalPages.value; i++) {
      await renderPage(i)
    }

    loading.value = false
  } catch (err: any) {
    error.value = err.message || '未知错误'
    loading.value = false
  }
}

function prevPage() {
  if (currentPage.value > 1) {
    currentPage.value--
    scrollToPage(currentPage.value)
  }
}

function nextPage() {
  if (currentPage.value < totalPages.value) {
    currentPage.value++
    scrollToPage(currentPage.value)
  }
}

function scrollToPage(pageNum: number) {
  const canvas = pageRefs.value.get(pageNum)
  if (canvas && pdfContainer.value) {
    canvas.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function close() {
  dialogVisible.value = false
}

function openInNewWindow() {
  window.open(fileUrl.value, '_blank')
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && dialogVisible.value) {
    close()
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

watch(() => props.modelValue, (newVal) => {
  if (newVal) {
    loadPdf()
  } else {
    pdfDoc.value = null
    pageRefs.value.clear()
    totalPages.value = 0
    currentPage.value = 1
  }
})
</script>

<style scoped lang="scss">
@import './index.scss';

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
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

.footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.page-info {
  min-width: 80px;
  text-align: center;
}

.file-type-label {
  font-size: 18px;
  font-weight: 600;

  &.pdf-label {
    color: var(--ice-color-danger);
  }
}

.loading-text {
  margin-top: 8px;
}
</style>
