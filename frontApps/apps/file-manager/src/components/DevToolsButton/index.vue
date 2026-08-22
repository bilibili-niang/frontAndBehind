<template>
  <div
    v-if="isDev"
    class="dev-tools-btn"
    :style="{ left: position.x + 'px', top: position.y + 'px' }"
    @mousedown="onDragStart"
  >
    <ice-dropdown :trigger="['click']" placement="topRight">
      <template #overlay>
          <ice-menu @click="handleMenuClick">
          <ice-menu-item key="logs-open">
            <template #icon>
              <Icon name="search" />
            </template>
            查看错误日志
          </ice-menu-item>
          <ice-menu-item key="logs-toggle">
            <template #icon>
              <Icon :name="isRecording ? 'pause' : 'play'" />
            </template>
            {{ isRecording ? '停止记录' : '开始记录' }}
          </ice-menu-item>
          <ice-menu-item key="clear">
            <template #icon>
              <Icon name="delete" />
            </template>
            清空日志
          </ice-menu-item>
        </ice-menu>
      </template>
      <Button type="primary" shape="circle" class="dev-tools-trigger">
        <template #icon>
          <BugOutlined />
        </template>
      </Button>
    </ice-dropdown>

  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { BugOutlined } from '@ant-design/icons-vue'
import { Icon } from '@pkg/ui'
import {
  isDevConsoleCaptureRecording,
  startDevConsoleCapture,
  stopDevConsoleCapture
} from '@/api/client'
import { devErrorLogApi } from '@/api'
import { openDevErrorLogDialog } from '../DevErrorLogDialog/index'

const isDev = (import.meta as any).env?.DEV

const STORAGE_KEY = 'dev-tools-btn-position'
const BTN_SIZE = 40

const defaultPosition = () => ({
  x: window.innerWidth - BTN_SIZE - 24,
  y: window.innerHeight - BTN_SIZE - 24
})

const position = ref(loadPosition())
const isRecording = ref(isDevConsoleCaptureRecording())

function loadPosition(): { x: number; y: number } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const pos = JSON.parse(saved)
      if (
        typeof pos.x === 'number' &&
        typeof pos.y === 'number' &&
        pos.x >= 0 &&
        pos.y >= 0
      ) {
        return pos
      }
    }
  } catch {
    /** ignore parse error */
  }
  return defaultPosition()
}

function savePosition() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(position.value))
  } catch {
    /** ignore storage error */
  }
}

let dragging = false
let dragOffset = { x: 0, y: 0 }

function onDragStart(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (target.closest('.ice-dropdown, .ice-dropdown-menu')) {
    return
  }

  dragging = true
  dragOffset = {
    x: e.clientX - position.value.x,
    y: e.clientY - position.value.y
  }

  document.addEventListener('mousemove', onDragMove)
  document.addEventListener('mouseup', onDragEnd)
}

function onDragMove(e: MouseEvent) {
  if (!dragging) return

  const maxX = window.innerWidth - BTN_SIZE
  const maxY = window.innerHeight - BTN_SIZE

  position.value = {
    x: Math.max(0, Math.min(e.clientX - dragOffset.x, maxX)),
    y: Math.max(0, Math.min(e.clientY - dragOffset.y, maxY))
  }
}

function onDragEnd() {
  dragging = false
  document.removeEventListener('mousemove', onDragMove)
  document.removeEventListener('mouseup', onDragEnd)
  savePosition()
}

function handleMenuClick({ key }: { key: string }) {
  if (key === 'logs-open') {
    openDevErrorLogDialog()
  } else if (key === 'logs-toggle') {
    if (isRecording.value) {
      stopDevConsoleCapture()
      isRecording.value = false
    } else {
      startDevConsoleCapture()
      isRecording.value = true
    }
  } else if (key === 'clear') {
    clearLogs()
  }
}

async function clearLogs() {
  try {
    await devErrorLogApi.clearLogs()
  } catch {
    /** 静默处理 */
  }
}
</script>

<style scoped lang="scss">
@import './index.scss';
</style>
