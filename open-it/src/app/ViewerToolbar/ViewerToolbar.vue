<script setup lang="ts">
// 查看器操作栏（可复用容器）：viewer 把动作注册进来，壳层统一渲染
// 动作 = { id, label, title?, active?, onClick }；后续编码切换/换行/导出等动作都挂这里
export interface ViewerAction {
  id: string
  label: string
  title?: string
  active?: boolean
  onClick: () => void
}

defineProps<{ actions: ViewerAction[] }>()
</script>

<template>
  <div class="viewer-toolbar">
    <button
      v-for="a in actions"
      :key="a.id"
      class="vt-btn"
      :class="{ active: a.active }"
      :title="a.title ?? a.label"
      @click="a.onClick"
    >
      {{ a.label }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.viewer-toolbar {
  display: flex;
  align-items: center;
  gap: var(--oi-space-2, 8px);
  flex-shrink: 0;
}

.vt-btn {
  padding: 2px 10px;
  border: 1px solid var(--oi-border);
  border-radius: 4px;
  background: none;
  color: var(--oi-fg-muted, #888);
  font-size: 12px;
  cursor: pointer;
  transition:
    color 0.15s cubic-bezier(0.2, 0, 0, 1),
    border-color 0.15s cubic-bezier(0.2, 0, 0, 1);

  &:hover {
    color: var(--oi-text);
    border-color: var(--oi-accent);
  }

  &.active {
    color: var(--oi-accent);
    border-color: var(--oi-accent);
    background: color-mix(in srgb, var(--oi-accent) 10%, transparent);
  }
}
</style>
