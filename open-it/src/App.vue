<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { listen } from '@tauri-apps/api/event'
import { useSettingsStore } from '@/stores/settings'
import { openFilePath } from '@/composables/useFileOpen'
import TitleBar from './app/TitleBar/TitleBar.vue'
import HomeView from './home/HomeView.vue'
import ViewerHost from './viewers/ViewerHost.vue'
import { useTabsStore } from './stores/tabs'
import { saveSession, restoreSession } from './composables/useSessionRestore'
import { bestForegroundOn } from './utils/contrast'
import Palette from './app/Palette/Palette.vue'

const settings = useSettingsStore()
const tabs = useTabsStore()

// 命令面板/快速切换（PRD §3.7 v1.5）：useShortcuts 分发事件，实例挂壳层
const paletteMode = ref<'commands' | 'switch' | null>(null)
function onPalette(e: Event): void {
  paletteMode.value = (e as CustomEvent<'commands' | 'switch'>).detail
}
function closePalette(): void {
  paletteMode.value = null
}
window.addEventListener('openit/palette', onPalette)
window.addEventListener('openit/esc', closePalette)

// 主题：system 跟随系统，手动直接切 data-theme
const media = window.matchMedia('(prefers-color-scheme: dark)')

function applyTheme(): void {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  // ADR-012 双槽消费方（TextView）按外壳明暗取槽
  window.dispatchEvent(new CustomEvent('openit/theme-changed', { detail: { dark } }))
}

onMounted(() => {
  applyTheme()
  applyAppearance()
  media.addEventListener('change', applyTheme)
  if (settings.restoreSession) void restoreSession()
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

// 会话快照：tabs 状态变化防抖 500ms 落库（PRD §3.1 会话恢复）
let sessionSaveTimer: number | undefined
watch(
  () => [tabs.tabs.map((t) => t.path), tabs.activeId],
  () => {
    if (sessionSaveTimer !== undefined) window.clearTimeout(sessionSaveTimer)
    sessionSaveTimer = window.setTimeout(() => void saveSession(), 500)
  },
)

// 外观三应用（主题文档 §2.4 通路）：缩放/连字走 CSS 变量，动效走 data-motion 属性
function applyAppearance(): void {
  // 自定义取色（主题文档 §3.5）：单色覆盖明暗两套预设，文字色按对比度自动取黑/白
  if (settings.accent) {
    document.documentElement.style.setProperty('--oi-accent', settings.accent)
    const rgb = settings.accent
    const r = parseInt(rgb.slice(1, 3), 16)
    const g = parseInt(rgb.slice(3, 5), 16)
    const b = parseInt(rgb.slice(5, 7), 16)
    document.documentElement.style.setProperty('--oi-accent-weak', `rgba(${r}, ${g}, ${b}, 0.12)`)
    document.documentElement.style.setProperty('--oi-accent-contrast', bestForegroundOn(settings.accent).color)
  } else {
    document.documentElement.style.removeProperty('--oi-accent')
    document.documentElement.style.removeProperty('--oi-accent-weak')
    document.documentElement.style.removeProperty('--oi-accent-contrast')
  }
  document.documentElement.style.setProperty('--oi-zoom', String(settings.zoom / 100))
  document.documentElement.style.setProperty(
    '--oi-ligatures',
    settings.ligatures ? 'normal' : 'none',
  )
  const reduced =
    settings.motion === 'reduced' ||
    (settings.motion === 'system' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
}

watch(
  () => [settings.zoom, settings.ligatures, settings.motion, settings.accent],
  applyAppearance,
)

function reopenLastClosed(): void {
  const closed = tabs.popClosed()
  if (closed) void openFilePath(closed.path)
}
</script>

<template>
  <div class="app-shell">
    <TitleBar @reopen-last="reopenLastClosed" @go-home="tabs.goHome()" />
    <main class="app-main">
      <HomeView v-if="!tabs.activeTab" />
      <ViewerHost v-else :tab="tabs.activeTab" />
    </main>
  </div>
  <Palette v-if="paletteMode" :mode="paletteMode" @close="closePalette" />
</template>

<style scoped lang="scss">
@use './app/app.scss';
</style>
