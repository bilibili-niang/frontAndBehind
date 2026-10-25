<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { useTabsStore } from '@/stores/tabs'

const emit = defineEmits<{ reopenLast: [] }>()
const tabs = useTabsStore()

function close(event: MouseEvent, id: string): void {
  event.stopPropagation()
  tabs.closeTab(id)
}

// Ctrl+Shift+T 重开（产品需求 §3.5）由 useShortcuts 统一注册，这里只听事件
function onReopenLast(): void {
  emit('reopenLast')
}
window.addEventListener('openit/reopen-last', onReopenLast)
onBeforeUnmount(() => window.removeEventListener('openit/reopen-last', onReopenLast))
</script>

<template>
  <div class="tabbar tabbar-inner" data-tauri-drag-region>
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
