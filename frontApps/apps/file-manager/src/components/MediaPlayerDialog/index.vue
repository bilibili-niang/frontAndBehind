<template>
  <Modal
    :open="dialogVisible"
    :title="null"
    :width="isFullscreen ? 'calc(100vw - 32px)' : 1000"
    :footer="null"
    :centered="!isFullscreen"
    :closable="false"
    :mask-closable="false"
    :destroy-on-close="true"
    :style="isFullscreen ? { top: '16px' } : undefined"
    @cancel="close"
    :class="['media-player-modal', { 'is-fullscreen': isFullscreen }]"
  >
    <div class="preview-header">
      <div class="preview-title">
        <span class="file-type-label media-label">MEDIA</span>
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
    <div class="preview-content">
      <div class="media-container">
        <!-- 视频播放器 -->
        <div v-if="isVideo" class="video-wrapper">
          <video
            ref="videoRef"
            class="custom-video-player"
            controls
            playsinline
            preload="metadata"
            @loadeddata="loading = false"
            @error="handleError"
          >
            <source :src="fileUrl" :type="videoType" />
            您的浏览器不支持视频播放。
          </video>
        </div>

        <!-- 音频播放器 -->
        <div v-else-if="isAudio" class="audio-wrapper">
          <div class="audio-cover">
            <CustomerServiceOutlined class="audio-icon" />
          </div>
          <div class="audio-info">
            <h3 class="audio-title">{{ fileName }}</h3>
            <p class="audio-subtitle">{{ formatSize(fileSize) }}</p>
          </div>
          <audio
            ref="audioRef"
            class="custom-audio-player"
            controls
            preload="metadata"
            @loadeddata="loading = false"
            @error="handleError"
          >
            <source :src="fileUrl" :type="audioType" />
            您的浏览器不支持音频播放。
          </audio>
        </div>

        <!-- 加载中 -->
        <div v-if="loading" class="loading-container">
          <ice-spin size="large" />
          <span class="mt-2">加载中...</span>
        </div>

        <!-- 错误提示 -->
        <div v-if="error" class="error-container">
          <ExclamationCircleOutlined class="error-icon" />
          <span class="mt-2 text-h6">无法加载媒体文件</span>
          <p class="text-caption text-grey mt-2">{{ error }}</p>
        </div>
      </div>
    </div>

    <div class="preview-footer">
      <div class="footer-placeholder"></div>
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
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  CloseOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  ExclamationCircleOutlined,
  CustomerServiceOutlined
} from '@ant-design/icons-vue'
import { fileApi } from '@/api'

const props = defineProps<{
  modelValue: boolean
  filePath: string
  fileName: string
  fileSize?: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const isFullscreen = ref(true)

const videoRef = ref<HTMLVideoElement>()
const audioRef = ref<HTMLAudioElement>()
const loading = ref(true)
const error = ref('')

const fileUrl = computed(() => {
  if (!props.filePath) return ''
  return fileApi.getMediaUrl(props.filePath)
})

const isVideo = computed(() => {
  const videoExtensions = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm']
  const ext = props.fileName?.split('.').pop()?.toLowerCase() || ''
  return videoExtensions.includes(ext)
})

const isAudio = computed(() => {
  const audioExtensions = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a']
  const ext = props.fileName?.split('.').pop()?.toLowerCase() || ''
  return audioExtensions.includes(ext)
})

const videoType = computed(() => {
  const ext = props.fileName?.split('.').pop()?.toLowerCase() || ''
  const typeMap: Record<string, string> = {
    'mp4': 'video/mp4',
    'avi': 'video/x-msvideo',
    'mkv': 'video/x-matroska',
    'mov': 'video/quicktime',
    'wmv': 'video/x-ms-wmv',
    'flv': 'video/x-flv',
    'webm': 'video/webm'
  }
  return typeMap[ext] || 'video/mp4'
})

const audioType = computed(() => {
  const ext = props.fileName?.split('.').pop()?.toLowerCase() || ''
  const typeMap: Record<string, string> = {
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'flac': 'audio/flac',
    'aac': 'audio/aac',
    'ogg': 'audio/ogg',
    'wma': 'audio/x-ms-wma',
    'm4a': 'audio/mp4'
  }
  return typeMap[ext] || 'audio/mpeg'
})

watch(() => props.modelValue, (newVal) => {
  if (newVal) {
    loading.value = true
    error.value = ''
  } else {
    if (videoRef.value) {
      videoRef.value.pause()
      videoRef.value.currentTime = 0
    }
    if (audioRef.value) {
      audioRef.value.pause()
      audioRef.value.currentTime = 0
    }
  }
})

function handleError(e: Event) {
  loading.value = false
  error.value = '文件无法播放或格式不受支持'
  console.error('Media load error:', e)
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

function formatSize(bytes?: number): string {
  if (!bytes || bytes === 0) return '未知大小'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}
</script>

<style scoped lang="scss">
@import './index.scss';

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.preview-subtitle {
  flex-shrink: 0;
  margin-top: 8px;
  margin-bottom: 12px;
  color: var(--color-text-disabled);
  word-break: break-all;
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
  flex-shrink: 0;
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

  &.media-label {
    color: #52c41a;
  }
}

.audio-icon {
  font-size: 80px;
  color: var(--ice-color-primary);
}

.error-icon {
  font-size: 64px;
  color: var(--ice-color-danger);
}
</style>
