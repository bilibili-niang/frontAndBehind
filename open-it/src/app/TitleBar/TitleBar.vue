<script setup lang="ts">
import { getCurrentWindow } from '@tauri-apps/api/window'
import TabBar from '../TabBar/TabBar.vue'
import SettingsDialog from '../SettingsDialog/SettingsDialog.vue'
import { onBeforeUnmount, ref } from 'vue'

const emit = defineEmits<{ reopenLast: [] }>()

const win = getCurrentWindow()
const showSettings = ref(false)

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
  <header class="titlebar" data-tauri-drag-region>
    <div class="brand" data-tauri-drag-region>Open It</div>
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
