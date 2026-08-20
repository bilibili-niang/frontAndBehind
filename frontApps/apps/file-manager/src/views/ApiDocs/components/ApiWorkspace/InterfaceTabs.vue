<template>
  <div class="interface-tabs">
    <div class="tabs-list">
      <div
        v-for="tab in tabs"
        :key="tab.id"
        :class="['tab-item', { active: tab.id === activeTabId }]"
        @click="select(tab.id)"
      >
        <span class="tab-method" :class="`method-${tab.method.toLowerCase()}`">{{ tab.method }}</span>
        <span class="tab-title">{{ tab.title }}</span>
        <span v-if="tabs.length > 1" class="tab-close" @click.stop="close(tab.id)">
          <CloseOutlined />
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CloseOutlined } from '@ant-design/icons-vue'

defineProps<{
  tabs: Array<{ id: string; method: string; title: string }>
  activeTabId: string | null
}>()

const emit = defineEmits<{
  select: [tabId: string]
  close: [tabId: string]
}>()

function select(tabId: string) {
  emit('select', tabId)
}

function close(tabId: string) {
  emit('close', tabId)
}
</script>

<style scoped lang="scss">
.interface-tabs {
  display: flex;
  align-items: stretch;
  min-height: 36px;
}

.tabs-list {
  display: flex;
  align-items: stretch;
  gap: 2px;
  padding: 6px 8px 0;
  overflow-x: auto;
}

.tab-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  background: var(--ice-color-bg-300);
  color: var(--color-text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  border: 1px solid transparent;
  border-bottom: none;

  &:hover {
    color: var(--color-text-base);
    background: var(--ice-color-bg-200);
  }

  &.active {
    background: var(--ice-color-bg-100);
    color: var(--color-text-base);
    border-color: var(--color-border-base);
  }
}

.tab-method {
  font-size: 11px;
  font-weight: 600;
}

.method-get { color: #52c41a; }
.method-post { color: #1890ff; }
.method-put { color: #fa8c16; }
.method-delete { color: #ff4d4f; }
.method-patch { color: #722ed1; }
.method-head { color: #13c2c2; }
.method-options { color: #52c41a; }

.tab-title {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 1;
  padding: 2px;
  border-radius: var(--radius-xs);
  transition: background 0.2s;

  &:hover {
    background: var(--color-border-base);
  }
}
</style>
