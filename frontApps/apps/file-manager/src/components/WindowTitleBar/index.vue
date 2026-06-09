<template>
  <div class="window-title-bar" @dblclick="toggleMaximize">
    <div class="window-title">
      <slot name="title">{{ title }}</slot>
    </div>
    <div class="window-center">
      <slot></slot>
    </div>
    <!-- 可拖拽区域 -->
    <div
      class="drag-area"
      :class="{ 'is-pressing': isPressing }"
      @mousedown="handleMouseDown"
      @mouseup="handleMouseUp"
      @mouseleave="handleMouseUp"
    >
      <div class="drag-content">
        <MenuUnfoldOutlined v-if="isElectronEnv" size="16" class="drag-icon" />
        <span class="drag-text">{{ isPressing ? '长按修改窗口位置' : '拖拽移动' }}</span>
      </div>
    </div>
    <div class="window-controls">
      <!-- 主题切换按钮 - 始终显示 -->
      <button
        class="window-btn theme-toggle"
        @click="toggleTheme"
        :title="themeStore.themeName"
      >
        <MoonOutlined v-if="themeStore.isDark" :style="{ fontSize: '14px' }" />
        <SunOutlined v-else :style="{ fontSize: '14px' }" />
      </button>
      <!-- Electron 环境特有的窗口控制按钮 -->
      <template v-if="isElectronEnv">
        <button class="window-btn minimize" @click="minimize" title="最小化">
          <MinusOutlined :style="{ fontSize: '14px' }" />
        </button>
        <button class="window-btn maximize" @click="toggleMaximize" :title="isMaximized ? '还原' : '最大化'">
          <BorderOutlined v-if="!isMaximized" :style="{ fontSize: '14px' }" />
          <SwapOutlined v-else :style="{ fontSize: '14px' }" />
        </button>
        <button class="window-btn close" @click="close" title="关闭">
          <CloseOutlined :style="{ fontSize: '14px' }" />
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import {
  CloseOutlined,
  MinusOutlined,
  BorderOutlined,
  SwapOutlined,
  MenuUnfoldOutlined,
  SunOutlined,
  MoonOutlined
} from '@ant-design/icons-vue'
import { useThemeStore } from '@/stores/theme'
import { isElectron } from '@/utils/env'

interface Props {
  title?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: 'SuperUtils'
})

const themeStore = useThemeStore()
const isMaximized = ref(false)
const isPressing = ref(false)
const isElectronEnv = isElectron()

function handleMouseDown(): void {
  isPressing.value = true
}

function handleMouseUp(): void {
  isPressing.value = false
}

function minimize() {
  if (isElectronEnv) {
    window.electronAPI.windowMinimize()
  }
}

async function toggleMaximize() {
  if (isElectronEnv) {
    await window.electronAPI.windowMaximize()
    isMaximized.value = await window.electronAPI.windowIsMaximized()
  }
}

function close() {
  if (isElectronEnv) {
    window.electronAPI.windowClose()
  }
}

async function toggleTheme() {
  await themeStore.toggleTheme()
}

onMounted(async () => {
  if (isElectronEnv) {
    isMaximized.value = await window.electronAPI.windowIsMaximized()
  }
  await themeStore.loadTheme()
})
</script>

<style scoped lang="scss">
@import './index.scss';
</style>
