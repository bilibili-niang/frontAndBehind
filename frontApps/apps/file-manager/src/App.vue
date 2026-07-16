<template>
  <ConfigProvider :theme="themeConfig" :prefixCls="PREFIX_CLS">
    <WelcomeWizard v-model="showWelcomeWizard" @complete="onWizardComplete" />

    <div v-if="!showWelcomeWizard" class="app-container">
      <!-- Electron 环境顶部栏 -->
      <header v-if="isElectronEnv" class="app-header">
        <!-- Electron 窗口拖拽区域 -->
        <div class="app-header__drag-area"></div>
        <div class="app-header__left">
          <GlassTabDropdown v-model="activeTab" :options="TAB_OPTIONS" @change="saveTab" />
        </div>
        <div class="app-header__right">
          <Badge :count="notificationStore.unreadCount" :overflow-count="99">
            <Button type="text" @click="notificationStore.toggleDrawer()" title="消息通知">
              <UiAntIcon name="BellOutlined" />
            </Button>
          </Badge>
          <Button type="text" @click="themeStore.toggleTheme" :title="themeStore.themeName">
            <UiAntIcon name="BulbOutlined" />
          </Button>
          <!-- Electron 窗口控制按钮 -->
          <div class="app-header__window-controls">
            <button class="window-btn" @click="handleWindowMinimize" title="最小化">
              <UiAntIcon name="MinusOutlined" />
            </button>
            <button class="window-btn" @click="handleWindowMaximize" :title="isMaximized ? '还原' : '最大化'">
              <UiAntIcon :name="isMaximized ? 'SwapOutlined' : 'BorderOutlined'" />
            </button>
            <button class="window-btn window-btn--close" @click="handleWindowClose" title="关闭">
              <UiAntIcon name="CloseOutlined" />
            </button>
          </div>
        </div>
      </header>

      <!-- 浏览器模式顶部导航栏 -->
      <nav v-else class="browser-nav-bar">
        <div class="browser-nav-left">
          <GlassTabDropdown v-model="activeTab" :options="TAB_OPTIONS" @change="saveTab" />
        </div>
        <div class="browser-nav-right">
          <Badge :count="notificationStore.unreadCount" :overflow-count="99">
            <Button type="text" @click="notificationStore.toggleDrawer()" title="消息通知" class="theme-toggle-btn">
              <UiAntIcon name="BellOutlined" />
            </Button>
          </Badge>
          <Button type="text" @click="themeStore.toggleTheme" :title="themeStore.themeName" class="theme-toggle-btn">
            <UiAntIcon name="BulbOutlined" />
          </Button>
        </div>
      </nav>

      <!-- 主内容区域 -->
      <main class="main-content">
        <div class="window-content">
          <RouterView v-slot="{ Component }">
            <KeepAlive :max="5">
              <component :is="Component" class="tab-view-pane" />
            </KeepAlive>
          </RouterView>
        </div>
      </main>

      <!-- 通知中心抽屉 -->
      <Drawer
        :open="notificationStore.drawerVisible"
        :width="400"
        placement="right"
        class="notification-drawer"
        :closable="true"
        destroy-on-close
        @close="notificationStore.closeDrawer()"
      >
        <template #title>
          <div class="notification-drawer-header">
            <span>消息通知</span>
            <div class="notification-drawer-actions">
              <Button size="small" @click="notificationStore.markAllRead()" :disabled="notificationStore.unreadCount === 0">
                全部已读
              </Button>
              <Button size="small" danger @click="notificationStore.clearRead()">
                清空已读
              </Button>
            </div>
          </div>
        </template>
        <NotificationCenter />
      </Drawer>

      <!-- 对话框组件 -->
      <DatabaseConfigDialog v-model:open="showConfigDialog" />
      <FileEditorDialog
        v-model="showFileEditor"
        :file-path="currentFile.path"
        :file-name="currentFile.name"
        :file-content="currentFile.content"
        @save="handleFileSave"
      />
      <ImagePreviewDialog
        v-model="showImagePreview"
        :file-path="currentFile.path"
        :file-name="currentFile.name"
      />
      <DocxPreviewDialog
        v-model="showDocxPreview"
        :file-path="currentFile.path"
        :file-name="currentFile.name"
      />
      <MediaPlayerDialog
        v-model="showMediaPlayer"
        :file-path="currentFile.path"
        :file-name="currentFile.name"
        :file-size="currentFile.size"
      />
      <PdfPreviewDialog
        v-model="showPdfPreview"
        :file-path="currentFile.path"
        :file-name="currentFile.name"
      />

      <DevToolsButton v-if="isElectronEnv || isDev" />
    </div>
  </ConfigProvider>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, provide, defineAsyncComponent } from 'vue'
import { RouterView } from 'vue-router'
import { PREFIX_CLS } from '@pkg/config'
import { ConfigProvider, UiAntIcon, message, Badge, Drawer, theme as antdTheme } from '@pkg/ui'

// 对话框组件（重型预览组件延迟加载，避免首屏请求爆炸）
const DatabaseConfigDialog = defineAsyncComponent(() => import('@/components/DatabaseConfigDialog/index.vue'))
const FileEditorDialog = defineAsyncComponent(() => import('@/components/FileEditorDialog/index.vue'))
const ImagePreviewDialog = defineAsyncComponent(() => import('@/components/ImagePreviewDialog/index.vue'))
const DocxPreviewDialog = defineAsyncComponent(() => import('@/components/DocxPreviewDialog/index.vue'))
const MediaPlayerDialog = defineAsyncComponent(() => import('@/components/MediaPlayerDialog/index.vue'))
const PdfPreviewDialog = defineAsyncComponent(() => import('@/components/PdfPreviewDialog/index.vue'))
const WelcomeWizard = defineAsyncComponent(() => import('@/components/WelcomeWizard/index.vue'))
const DevToolsButton = defineAsyncComponent(() => import('@/components/DevToolsButton/index.vue'))
import GlassTabDropdown from '@/components/GlassTabDropdown/index.tsx'
const NotificationCenter = defineAsyncComponent(() => import('@/components/NotificationCenter/index.vue'))
import { TAB_OPTIONS } from '@/config/tabs'

// Store 和工具
import { useConfigStore } from '@/stores/config'
import { useIndexingStore } from '@/stores/indexing'
import { useNotificationStore } from '@/stores/notifications'
import { configApi } from '@/api'
import { useFilePreview } from '@/composables/useFilePreview'
import { useTabManager } from '@/composables/useTabManager'
import { useThemeManager } from '@/composables/useThemeManager'
import { useWelcomeWizard } from '@/composables/useWelcomeWizard'
import { isElectron } from '@/utils/env'

const configStore = useConfigStore()
const indexingStore = useIndexingStore()
const notificationStore = useNotificationStore()

// Electron 窗口控制
const isMaximized = ref(false)

async function handleWindowMinimize() {
  if (isElectronEnv) {
    await window.electronAPI.windowMinimize()
  }
}

async function handleWindowMaximize() {
  if (isElectronEnv) {
    await window.electronAPI.windowMaximize()
    isMaximized.value = await window.electronAPI.windowIsMaximized()
  }
}

async function handleWindowClose() {
  if (isElectronEnv) {
    await window.electronAPI.windowClose()
  }
}

/**
 * 判断是否运行在 Electron 环境中
 */
const isElectronEnv = isElectron()

/**
 * 判断是否为开发环境
 */
const isDev = (import.meta as any).env?.DEV

const { activeTab, loadSavedTab, saveActiveTab: saveTab } = useTabManager()
const { themeStore, initTheme } = useThemeManager()
const { showWelcomeWizard, onWizardComplete } = useWelcomeWizard()

const {
  showFileEditor,
  showImagePreview,
  showDocxPreview,
  showMediaPlayer,
  showPdfPreview,
  currentFile,
  openImagePreview,
  openPdfPreview,
  openDocxPreview,
  openMediaPlayer,
  openFileEditor,
  handleFileSave
} = useFilePreview()

const showConfigDialog = ref(false)

/**
 * 运行时读取 --ice-color-primary CSS 变量，确保与设计令牌一致
 * 避免硬编码 hex，主题切换时自动跟随
 */
const cssVarPrimary = ref('')

function readPrimaryColorVar() {
  if (typeof window === 'undefined') return ''
  return getComputedStyle(document.documentElement)
    .getPropertyValue('--ice-color-primary')
    .trim()
}

onMounted(() => {
  cssVarPrimary.value = readPrimaryColorVar() || '#3b82f6'
})

const themeConfig = computed(() => ({
  token: {
    colorPrimary: cssVarPrimary.value,
  },
  algorithm: themeStore.isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
}))

provide('openImagePreview', openImagePreview)
provide('openPdfPreview', openPdfPreview)
provide('openDocxPreview', openDocxPreview)
provide('openMediaPlayer', openMediaPlayer)
provide('openFileEditor', openFileEditor)

onMounted(async () => {
  // 检查窗口最大化状态
  if (isElectronEnv) {
    isMaximized.value = await window.electronAPI.windowIsMaximized()
  }
  await loadSavedTab()
  await initTheme()

  // 启动通知轮询
  notificationStore.startPolling()

  try {
    await configApi.healthCheck()
  } catch (error) {
    console.error('后端服务不可用:', error)
    message.warning('后端服务未启动，请运行 npm run server')
  }

  await configStore.loadConfig()
  showWelcomeWizard.value = false
})

onUnmounted(() => {
  notificationStore.stopPolling()
})
</script>

<style lang="scss">
@import './App.scss';
</style>
