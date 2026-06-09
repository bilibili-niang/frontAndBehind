<template>
  <span class="file-icon">
    <FileTextOutlined v-if="isDocument" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <FileImageOutlined v-else-if="isImage" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <VideoCameraOutlined v-else-if="isVideo" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <CustomerServiceOutlined v-else-if="isAudio" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <FilePdfOutlined v-else-if="isPdf" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <FileZipOutlined v-else-if="isArchive" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <CodeOutlined v-else-if="isCode" :style="{ fontSize: `${size}px`, color: iconColor }" />
    <FileOutlined v-else :style="{ fontSize: `${size}px`, color: iconColor }" />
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

const iconColor = computed(() => {
  const e = ext.value

  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'].includes(e)) return '#9c27b0'
  if (['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'].includes(e)) return '#f44336'
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'].includes(e)) return '#ff9800'
  if (['pdf'].includes(e)) return '#f44336'
  if (['doc', 'docx'].includes(e)) return '#2196f3'
  if (['xls', 'xlsx', 'csv'].includes(e)) return '#4caf50'
  if (['ppt', 'pptx'].includes(e)) return '#ff9800'
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return '#ffc107'
  if (['exe', 'msi', 'dmg', 'appimage', 'deb', 'rpm'].includes(e)) return '#9e9e9e'
  if (['js', 'ts', 'vue', 'jsx', 'tsx', 'py', 'java', 'go', 'rs', 'cpp', 'c', 'cs', 'php', 'rb', 'swift', 'kt', 'html', 'css', 'json', 'xml', 'sql'].includes(e)) return '#00bcd4'

  return '#757575'
})
</script>

<style scoped lang="scss">
.file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
