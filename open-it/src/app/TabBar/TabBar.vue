<script setup lang="ts">
import { useTabsStore } from '@/stores/tabs'

const emit = defineEmits<{ reopenLast: [] }>()
const tabs = useTabsStore()

function close(event: MouseEvent, id: string): void {
  event.stopPropagation()
  tabs.closeTab(id)
}

function onKeydown(event: KeyboardEvent): void {
  // Ctrl+Shift+T 重开刚关的文件（产品需求 §3.5）
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 't') {
    event.preventDefault()
    emit('reopenLast')
  }
  if (event.ctrlKey && event.key.toLowerCase() === 'w' && tabs.activeId) {
    event.preventDefault()
    tabs.closeTab(tabs.activeId)
  }
}

window.addEventListener('keydown', onKeydown)
</script>

<template>
  <div class="tabbar-inner" data-tauri-drag-region>
    <div
      v-for="(tab, index) in tabs.tabs"
      :key="tab.id"
      class="tab"
      :class="{ active: tab.id === tabs.activeId, errored: tab.error }"
      data-tauri-drag-region
      @click="tabs.activate(tab.id)"
      @dragover.prevent
      @drop.prevent="tabs.reorder(index, index)"
    >
      <span class="tab-name" data-tauri-drag-region>{{ tab.name }}</span>
      <button class="tab-close" title="关闭 (Ctrl+W)" @click="close($event, tab.id)">×</button>
    </div>
    <span v-if="tabs.canReopen" class="reopen-hint">Ctrl+Shift+T 重开</span>
  </div>
</template>

<style scoped lang="scss">
@use './TabBar.scss';
</style>
