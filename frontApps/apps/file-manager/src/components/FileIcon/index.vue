<template>
  <span
    class="file-icon"
    :class="['file-icon--size-' + size, 'file-icon--type-' + iconType]"
  >
    <FileTextOutlined v-if="isDocument" />
    <FileImageOutlined v-else-if="isImage" />
    <VideoCameraOutlined v-else-if="isVideo" />
    <CustomerServiceOutlined v-else-if="isAudio" />
    <FilePdfOutlined v-else-if="isPdf" />
    <FileZipOutlined v-else-if="isArchive" />
    <CodeOutlined v-else-if="isCode" />
    <FileOutlined v-else />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  FileOutlined,
  FileTextOutlined,
  FileImageOutlined,
  VideoCameraOutlined,
  CustomerServiceOutlined,
  FilePdfOutlined,
  FileZipOutlined,
  CodeOutlined
} from '@ant-design/icons-vue'

interface Props {
  extension: string
  size?: number
}

const props = withDefaults(defineProps<Props>(), {
  size: 24
})

const ext = computed(() => props.extension?.toLowerCase() || '')

const isImage = computed(() => ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'].includes(ext.value))
const isVideo = computed(() => ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v', '3gp'].includes(ext.value))
const isAudio = computed(() => ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a', 'opus'].includes(ext.value))
const isPdf = computed(() => ['pdf'].includes(ext.value))
const isDocument = computed(() => ['doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'txt', 'log', 'md', 'markdown'].includes(ext.value))
const isArchive = computed(() => ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext.value))
const isCode = computed(() => {
  const codeExtensions = ['js', 'ts', 'vue', 'jsx', 'tsx', 'py', 'java', 'go', 'rs', 'cpp', 'c', 'h', 'hpp', 'cs', 'php', 'rb', 'swift', 'kt', 'html', 'css', 'scss', 'sass', 'less', 'json', 'xml', 'sql', 'sh', 'bash', 'ps1', 'cmd', 'bat']
  return codeExtensions.includes(ext.value)
})

const iconType = computed(() => {
  const e = ext.value
  if (isImage.value) return 'image'
  if (isVideo.value) return 'video'
  if (isAudio.value) return 'audio'
  if (isPdf.value) return 'pdf'
  if (['doc', 'docx'].includes(e)) return 'doc'
  if (['xls', 'xlsx', 'csv'].includes(e)) return 'sheet'
  if (['ppt', 'pptx'].includes(e)) return 'slide'
  if (isDocument.value) return 'text'
  if (isArchive.value) return 'archive'
  if (['exe', 'msi', 'dmg', 'appimage', 'deb', 'rpm'].includes(e)) return 'app'
  if (isCode.value) return 'code'
  return 'default'
})
</script>

<style scoped lang="scss">
.file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;

  // 尺寸阶梯：通过 class 控制（避免行内 style）
  &--size-16 { font-size: 16px; }
  &--size-18 { font-size: 18px; }
  &--size-20 { font-size: 20px; }
  &--size-24 { font-size: 24px; }
  &--size-28 { font-size: 28px; }
  &--size-32 { font-size: 32px; }
  &--size-40 { font-size: 40px; }
  &--size-48 { font-size: 48px; }
  &--size-64 { font-size: 64px; }
  &--size-80 { font-size: 80px; }

  // 类型颜色：保留原视觉（按主题色收敛）
  &--type-image { color: #9c27b0; }
  &--type-video { color: var(--ice-color-danger); }
  &--type-audio { color: var(--ice-color-warning); }
  &--type-pdf   { color: var(--ice-color-danger); }
  &--type-doc   { color: var(--ice-color-primary); }
  &--type-sheet { color: var(--ice-color-success); }
  &--type-slide { color: var(--ice-color-warning); }
  &--type-text  { color: var(--color-text-secondary); }
  &--type-archive { color: var(--ice-color-warning); }
  &--type-app   { color: var(--color-text-tertiary); }
  &--type-code  { color: var(--ice-color-info); }
  &--type-default { color: var(--color-text-tertiary); }
}
</style>
