<script setup lang="ts">
import { getCurrentWindow } from '@tauri-apps/api/window'
import TabBar from '../TabBar/TabBar.vue'
import SettingsDialog from '../SettingsDialog/SettingsDialog.vue'
import { onBeforeUnmount, ref } from 'vue'

const emit = defineEmits<{ reopenLast: [] ; goHome: [] }>()

const win = getCurrentWindow()
const showSettings = ref(false)

// 自定义窗口拖动（data-tauri-drag-region 在本机失效的兜底）：header 全区
// mousedown → startDragging 原生拖动循环。排除整条 tabbar（含标签间空隙）：
// 原生拖动会把按下滑动的手势判定为拖拽意图，click 不再派发——
// 任何可能承载点击的区域（按钮/标签/标签条）都不得进入拖动
function onDragStart(e: MouseEvent): void {
  if (e.button !== 0) return
  if ((e.target as HTMLElement).closest('button, .tabbar')) return
  void win.startDragging()
}

function onToggleSettings(): void {
  showSettings.value = !showSettings.value
}
function onEsc(): void {
  showSettings.value = false
}
window.addEventListener('openit/toggle-settings', onToggleSettings)
window.addEventListener('openit/esc', onEsc)
onBeforeUnmount(() => {
  window.removeEventListener('openit/toggle-settings', onToggleSettings)
  window.removeEventListener('openit/esc', onEsc)
})

function minimize(): void {
  void win.minimize()
}
function toggleMaximize(): void {
  void win.toggleMaximize()
}
function close(): void {
  void win.close()
}
</script>

<template>
  <header class="titlebar" data-tauri-drag-region @mousedown="onDragStart">
    <div
      class="brand"
      data-tauri-drag-region
      title="回到首页"
      @mousedown.stop
      @click="emit('goHome')"
    >Open It</div>
    <TabBar class="tabbar" @reopen-last="emit('reopenLast')" />
    <div class="actions">
      <button class="action-btn" title="设置" @click="showSettings = true">⚙</button>
      <div class="win-controls" data-tauri-drag-region>
        <button class="win-btn" title="最小化" @click="minimize">─</button>
        <button class="win-btn" title="最大化" @click="toggleMaximize">□</button>
        <button class="win-btn win-close" title="关闭" @click="close">×</button>
      </div>
    </div>
    <SettingsDialog v-if="showSettings" @close="showSettings = false" />
  </header>
</template>

<style scoped lang="scss">
@use './TitleBar.scss';
</style>
