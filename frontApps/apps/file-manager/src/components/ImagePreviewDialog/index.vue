<template>
  <Modal
    :open="dialogVisible"
    :title="null"
    :width="isFullscreen ? '100%' : 1000"
    :fullScreen="isFullscreen"
    :rootClassName="isFullscreen ? 'ui-modal-fullscreen' : ''"
    :style="isFullscreen ? fullscreenModalStyle : undefined"
    :footer="null"
    :centered="!isFullscreen"
    :closable="false"
    :mask-closable="false"
    :destroy-on-close="true"
    @cancel="close"
    class="image-preview-modal"
  >
    <div class="image-preview-header">
      <div class="image-preview-title">
        <PictureOutlined />
        <span class="image-file-name">{{ fileName }}</span>
      </div>
      <div class="image-preview-actions">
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

    <div class="image-preview-subtitle">{{ filePath }}</div>

    <div class="image-preview-content">
      <div class="image-preview-container">
        <img
          v-if="imageUrl"
          :src="imageUrl"
          :alt="fileName"
          class="image-preview-image"
          @load="onImageLoad"
          @error="onImageError"
        />
        <div v-else-if="loading" class="image-loading-container">
          <ice-spin size="large" />
        </div>
        <div v-else-if="error" class="image-error-container">无法加载图片</div>
      </div>
    </div>

    <div class="image-preview-footer">
      <div class="footer-placeholder"></div>
      <div class="footer-actions">
        <Button type="primary" ghost @click="openWithSystem">
          <template #icon>
            <Icon name="preview" />
          </template>
          用系统默认程序打开
        </Button>
        <Button @click="close">关闭</Button>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { CloseOutlined, FullscreenOutlined, FullscreenExitOutlined, PictureOutlined } from '@ant-design/icons-vue'
import { Icon, message } from '@pkg/ui'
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

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const isFullscreen = ref(true)
const imageUrl = ref('')
const loading = ref(false)
const error = ref(false)

const fullscreenModalStyle = {
  top: '0',
  margin: '0',
  paddingBottom: '0',
  maxWidth: '100vw',
  width: '100vw'
}

watch(
  () => props.modelValue,
  (newVal) => {
    if (newVal) {
      void loadImage()
    } else {
      cleanup()
    }
  }
)

watch(
  () => [props.filePath, props.fileName],
  () => {
    if (props.modelValue) {
      void loadImage()
    }
  }
)

async function loadImage() {
  if (!props.filePath) return

  loading.value = true
  error.value = false

  imageUrl.value = fileApi.getMediaUrl(props.filePath)
}

function onImageLoad() {
  loading.value = false
}

function onImageError() {
  loading.value = false
  error.value = true
}

function openWithSystem() {
  fileApi.openWithSystem(props.filePath).catch((err) => {
    console.error('Error opening file with system:', err)
    message.error('无法打开文件')
  })
}

function close() {
  dialogVisible.value = false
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

function cleanup() {
  imageUrl.value = ''
  loading.value = false
  error.value = false
}
</script>

<style scoped lang="scss">
@import './index.scss';
</style>
