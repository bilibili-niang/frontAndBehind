<template>
  <a-dropdown :trigger="['click']" placement="bottomLeft" :overlayClassName="'tab-dropdown-overlay'">
    <Button type="text" class="tab-dropdown-trigger">
      <Icon :name="activeInfo?.icon || 'folder'" />
      <span class="tab-dropdown-label">{{ activeInfo?.label || '选择功能' }}</span>
      <DownOutlined />
    </Button>
    <template #overlay>
      <a-menu :selectedKeys="[modelValue]" @click="handleMenuClick" class="tab-dropdown-menu">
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
.tab-dropdown-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-base);
  background: var(--ice-color-bg-300);
  color: var(--color-text-base);
  box-shadow: none;

  &:hover {
    background: var(--ice-color-bg-200);
  }
}

.tab-dropdown-label {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:global(.tab-dropdown-overlay .ice-dropdown-menu) {
  min-width: 188px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-base);
  background: var(--ice-color-bg-300);
  color: var(--color-text-base);
  box-shadow: var(--ui-shadow-soft);
}

:global(.tab-dropdown-overlay .ice-dropdown-menu-item) {
  color: var(--color-text-base);
}

:global(.tab-dropdown-overlay .ice-dropdown-menu-item:hover) {
  background: var(--ice-color-bg-200);
}

:global(.tab-dropdown-overlay .ice-dropdown-menu-item-selected) {
  background: var(--ice-color-primary-01);
  color: var(--ice-color-primary);
}
</style>