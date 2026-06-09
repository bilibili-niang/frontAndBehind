<template>
  <a-dropdown :trigger="['click']" placement="bottomLeft" :overlayClassName="'tab-dropdown-overlay'">
    <Button type="text" class="tab-dropdown__trigger">
      <Icon :name="activeInfo?.icon || 'folder'" />
      <span class="tab-dropdown__label">{{ activeInfo?.label || '选择功能' }}</span>
      <DownOutlined />
    </Button>
    <template #overlay>
      <a-menu :selectedKeys="[modelValue]" @click="handleMenuClick" class="tab-dropdown__menu">
        <a-menu-item v-for="tab in options" :key="tab.value">
          <template #icon>
            <Icon :name="tab.icon" />
          </template>
          {{ tab.label }}
        </a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DownOutlined } from '@ant-design/icons-vue'
import { Icon } from '@pkg/ui'

interface TabOption {
  value: string
  label: string
  icon: string
}

const props = defineProps<{
  modelValue: string
  options: TabOption[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'change', value: string): void
}>()

const activeInfo = computed(() => props.options.find(item => item.value === props.modelValue))

function handleMenuClick({ key }: { key: string }) {
  emit('update:modelValue', key)
  emit('change', key)
}
</script>

<style scoped lang="scss">
.tab-dropdown__trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border-color, rgba(5, 5, 5, 0.12));
  background: var(--surface-color, #ffffff);
  color: var(--text-color, rgba(0, 0, 0, 0.88));
  box-shadow: none;

  &:hover {
    background: var(--surface-variant-color, #eef2f6);
  }
}

.tab-dropdown__label {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:global(.tab-dropdown-overlay .ice-dropdown-menu) {
  min-width: 188px;
  border-radius: 8px;
  border: 1px solid var(--border-color, rgba(5, 5, 5, 0.12));
  background: var(--surface-color, #ffffff);
  color: var(--text-color, rgba(0, 0, 0, 0.88));
  box-shadow: none;
}

:global(.tab-dropdown-overlay .ice-dropdown-menu-item) {
  color: var(--text-color, rgba(0, 0, 0, 0.88));
}

:global(.tab-dropdown-overlay .ice-dropdown-menu-item:hover) {
  background: var(--surface-variant-color, #eef2f6);
}

:global(.tab-dropdown-overlay .ice-dropdown-menu-item-selected) {
  background: rgba(var(--v-theme-primary), 0.12);
}
</style>
