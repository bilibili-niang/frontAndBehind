<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { listen } from '@tauri-apps/api/event'
import { useSettingsStore } from '@/stores/settings'
import { openFilePath } from '@/composables/useFileOpen'
import { takeStartupFiles } from '@/services/bridge'
import TitleBar from './app/TitleBar/TitleBar.vue'
import HomeView from './home/HomeView.vue'
import ViewerHost from './viewers/ViewerHost.vue'
import { useTabsStore } from './stores/tabs'
import { bestForegroundOn } from './utils/contrast'
import { track } from './utils/telemetry'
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

  // 首启动 argv 文件（冷启动双击关联文件）：拉取模型（竞态修复 2026-10-26）——
  // Rust setup 存 state，此处监听注册完成后主动取走，emit 丢事件问题不复存在
  void takeStartupFiles().then((files) => {
    for (const path of files) {
      void openFilePath(path)
    }
  })
})

watch(() => settings.theme, applyTheme)

// tab 切换埋点（诊断用）+ 滑动方向（索引增→左滑，减→右滑；首页视为索引 -1）
const slideName = ref('slide-left')
function indexOfId(id: string | null): number {
  if (!id) return -1
  return tabs.tabs.findIndex((t) => t.id === id)
}
watch(
  () => tabs.activeId,
  (to, from) => {
    if (to !== from) track({ type: 'tab-switch', from: from ?? 'home', to: to ?? 'home' })
    const di = indexOfId(to) - indexOfId(from)
    if (di !== 0) slideName.value = di > 0 ? 'slide-left' : 'slide-right'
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
  document.documentElement.style.setProperty('--oi-ligatures', settings.ligatures ? 'normal' : 'none')
  const reduced =
    settings.motion === 'reduced' ||
    (settings.motion === 'system' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
}

watch(() => [settings.zoom, settings.ligatures, settings.motion, settings.accent], applyAppearance)

function reopenLastClosed(): void {
  const closed = tabs.popClosed()
  if (closed) void openFilePath(closed.path)
}
</script>

<template>
  <div class="app-shell">
    <TitleBar @reopen-last="reopenLastClosed" @go-home="tabs.goHome()" />
    <main class="app-main">
      <Transition :name="slideName" mode="out-in">
        <HomeView v-if="!tabs.activeTab" key="home" />
        <ViewerHost v-else :key="tabs.activeTab.id" :tab="tabs.activeTab" />
      </Transition>
    </main>
  </div>
  <Palette v-if="paletteMode" :mode="paletteMode" @close="closePalette" />
</template>

<style scoped lang="scss">
@use './app/app.scss';

/* 方向感知滑动切换（标签索引增→新视图从右滑入，反之从左） */
.slide-left-enter-active,
.slide-left-leave-active,
.slide-right-enter-active,
.slide-right-leave-active {
  transition:
    transform 0.22s cubic-bezier(0.2, 0, 0, 1),
    opacity 0.22s cubic-bezier(0.2, 0, 0, 1);
}

.slide-left-enter-from {
  transform: translateX(6%);
  opacity: 0.4;
}
.slide-left-leave-to {
  transform: translateX(-6%);
  opacity: 0.4;
}

.slide-right-enter-from {
  transform: translateX(-6%);
  opacity: 0.4;
}
.slide-right-leave-to {
  transform: translateX(6%);
  opacity: 0.4;
}
</style>
