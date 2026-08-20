<template>
  <div class="sidebar-tree-node">
    <div
      :class="[
        'sidebar-node-row',
        { 'is-active': isActive, 'is-leaf': node.isLeaf }
      ]"
      @click="onRowClick"
    >
      <span
        class="sidebar-node-toggle"
        @click.stop="onToggle"
      >
        <DownOutlined v-if="!node.isLeaf && expanded" />
        <RightOutlined v-else-if="!node.isLeaf" />
        <span v-else class="sidebar-node-placeholder" />
      </span>

      <span v-if="node.color" class="sidebar-node-method" :class="`method-${node.color}`">
        {{ node.method }}
      </span>
      <span v-else class="sidebar-node-title">{{ node.title }}</span>

      <span v-if="node.count > 0" class="sidebar-node-count">{{ node.count }}</span>

      <span
        v-if="node.isLeaf && favorite"
        class="sidebar-node-favorite"
        @click.stop="onToggleFavorite"
      >
        <StarFilled />
      </span>
    </div>

    <div v-if="!node.isLeaf && expanded && node.children" class="sidebar-node-children">
      <SidebarTreeNode
        v-for="child in node.children"
        :key="child.key"
        :node="child"
        :collapsed-tags="collapsedTags"
        :active-tab-id="activeTabId"
        :favorites="favorites"
        @select="$emit('select', $event)"
        @toggle="$emit('toggle', $event)"
        @toggle-favorite="$emit('toggle-favorite', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DownOutlined, RightOutlined, StarFilled } from '@ant-design/icons-vue'
import SidebarTreeNode from './SidebarTreeNode.vue'

const props = defineProps<{
  node: any
  collapsedTags: Set<string>
  activeTabId: string | null
  favorites: Set<string>
}>()

const emit = defineEmits<{
  select: [event: [number, string, string]]
  toggle: [tagKey: string]
  'toggle-favorite': [tabId: string]
}>()

const expanded = computed(() => {
  if (props.node.isLeaf) return false
  return !props.collapsedTags.has(props.node.key)
})

const isActive = computed(() => {
  if (!props.activeTabId || !props.node.isLeaf) return false
  return props.node.key === props.activeTabId
})

const favorite = computed(() => {
  if (!props.node.isLeaf) return false
  return props.favorites.has(props.node.key)
})

function onRowClick() {
  if (props.node.isLeaf) {
    emit('select', [props.node.docId, props.node.path, props.node.method])
  }
}

function onToggle() {
  if (props.node.isLeaf) return
  emit('toggle', props.node.key)
}

function onToggleFavorite() {
  if (!props.node.isLeaf) return
  emit('toggle-favorite', props.node.key)
}
</script>

<style scoped lang="scss">
.sidebar-tree-node {
  font-size: 13px;
}

.sidebar-node-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  cursor: pointer;
  transition: background 0.2s;

  &:hover {
    background: var(--ice-color-bg-300);
  }

  &.is-active {
    background: var(--ice-color-primary-weak);
    color: var(--ice-color-primary);
  }

  &.is-leaf {
    padding-left: 28px;
  }
}

.sidebar-node-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  flex-shrink: 0;
}

.sidebar-node-placeholder {
  display: inline-block;
  width: 16px;
}

.sidebar-node-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-node-count {
  color: var(--color-text-secondary);
  font-size: 12px;
  flex-shrink: 0;
}

.sidebar-node-method {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: var(--radius-xs);
  line-height: 18px;
  flex-shrink: 0;
}

.method-get {
  color: #52c41a;
  background: rgba(82, 196, 26, 0.1);
}

.method-post {
  color: #1890ff;
  background: rgba(24, 144, 255, 0.1);
}

.method-put {
  color: #fa8c16;
  background: rgba(250, 140, 22, 0.1);
}

.method-delete {
  color: #ff4d4f;
  background: rgba(255, 77, 79, 0.1);
}

.method-patch {
  color: #722ed1;
  background: rgba(114, 46, 209, 0.1);
}

.method-head {
  color: #13c2c2;
  background: rgba(19, 194, 194, 0.1);
}

.method-options {
  color: #52c41a;
  background: rgba(82, 196, 26, 0.1);
}

.method-default {
  color: var(--color-text-secondary);
  background: var(--ice-color-bg-300);
}

.sidebar-node-favorite {
  color: #faad14;
  margin-left: auto;
  flex-shrink: 0;
}

.sidebar-node-children {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
</style>
