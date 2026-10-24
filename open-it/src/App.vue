<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { listen } from '@tauri-apps/api/event'
import { useSettingsStore } from '@/stores/settings'
import { openFilePath } from '@/composables/useFileOpen'
import TitleBar from './app/TitleBar/TitleBar.vue'
import HomeView from './home/HomeView.vue'
import ViewerHost from './viewers/ViewerHost.vue'
import { useTabsStore } from './stores/tabs'

const settings = useSettingsStore()
const tabs = useTabsStore()

// 主题：system 跟随系统，手动直接切 data-theme
const media = window.matchMedia('(prefers-color-scheme: dark)')

function applyTheme(): void {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

onMounted(() => {
  applyTheme()
  media.addEventListener('change', applyTheme)
  // 旅程 B：拖 N 个文件进窗口 = 多标签（onDragDropEvent 的 drop 载荷是绝对路径数组）
  getCurrentWebview()
    .onDragDropEvent((event) => {
      if (event.payload.type === 'drop') {
        for (const path of event.payload.paths) {
          void openFilePath(path)
        }
      }
    })
    .then((unlisten) => {
      window.addEventListener('beforeunload', () => unlisten())
    })
  // 旅程 A：单实例转发（ADR-004）——二次启动的文件路径事件
  void listen<string[]>('openit/open-paths', (event) => {
    for (const path of event.payload) {
      void openFilePath(path)
    }
  })
})

watch(() => settings.theme, applyTheme)

function reopenLastClosed(): void {
  const closed = tabs.popClosed()
  if (closed) void openFilePath(closed.path)
}
</script>

<template>
  <div class="app-shell">
    <TitleBar @reopen-last="reopenLastClosed" />
    <main class="app-main">
      <HomeView v-if="!tabs.activeTab" />
      <ViewerHost v-else :tab="tabs.activeTab" />
    </main>
  </div>
</template>

<style scoped lang="scss">
@use './app/app.scss';
</style>
