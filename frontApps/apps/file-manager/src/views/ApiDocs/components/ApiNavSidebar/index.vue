<template>
  <teleport v-if="isMobile" to="body">
    <transition name="drawer">
      <div v-if="visible" class="api-nav-sidebar-drawer">
        <div class="sidebar-drawer-header">
          <div class="sidebar-drawer-title">API 文档</div>
          <Button size="small" @click="close">关闭</Button>
        </div>
        <div class="sidebar-drawer-body">
          <div class="sidebar-header">
            <Button type="primary" size="small" block @click="onImport">
              <template #icon>
                <UploadOutlined />
              </template>
              导入文档
            </Button>
          </div>

          <div class="sidebar-search">
            <ice-input
              ref="searchInputRef"
              :value="searchQuery"
              placeholder="搜索接口..."
              allow-clear
              size="small"
              class="sidebar-search-input"
              @update:value="onSearchChange"
            >
              <template #prefix>
                <SearchOutlined />
              </template>
            </ice-input>
          </div>

          <div class="sidebar-favorites" v-if="favoriteTabs.length > 0">
            <div class="sidebar-section-title">收藏夹</div>
            <div
              v-for="tab in favoriteTabs"
              :key="tab.id"
              :class="['favorite-item', { active: tab.id === activeTabId }]"
              @click="onSelectFavorite(tab)"
            >
              <span class="favorite-method" :class="`method-${tab.method.toLowerCase()}`">
                {{ tab.method }}
              </span>
              <span class="favorite-title">{{ tab.title }}</span>
            </div>
          </div>

          <div class="sidebar-tree">
            <SidebarTree
              :doc-list="docList"
              :all-docs="allDocs"
              :search-query="searchQuery"
              :collapsed-tags="collapsedTags"
              :active-tab-id="activeTabId"
              :favorites="favorites"
              @select-method="onSelectMethod"
              @toggle-tag="onToggleTag"
              @toggle-favorite="onToggleFavorite"
            />
          </div>
        </div>
      </div>
    </transition>
    <transition name="mask">
      <div v-if="visible" class="sidebar-drawer-mask" @click="close" />
    </transition>
  </teleport>

  <div v-else class="api-nav-sidebar">
    <div class="sidebar-header">
      <Button type="primary" size="small" block @click="onImport">
        <template #icon>
          <UploadOutlined />
        </template>
        导入文档
      </Button>
    </div>

    <div class="sidebar-search">
      <ice-input
        ref="searchInputRef"
        :value="searchQuery"
        placeholder="搜索接口..."
        allow-clear
        size="small"
        class="sidebar-search-input"
        @update:value="onSearchChange"
      >
        <template #prefix>
          <SearchOutlined />
        </template>
      </ice-input>
    </div>

    <div class="sidebar-favorites" v-if="favoriteTabs.length > 0">
      <div class="sidebar-section-title">收藏夹</div>
      <div
        v-for="tab in favoriteTabs"
        :key="tab.id"
        :class="['favorite-item', { active: tab.id === activeTabId }]"
        @click="onSelectFavorite(tab)"
      >
        <span class="favorite-method" :class="`method-${tab.method.toLowerCase()}`">
          {{ tab.method }}
        </span>
        <span class="favorite-title">{{ tab.title }}</span>
      </div>
    </div>

    <div class="sidebar-tree">
      <SidebarTree
        :doc-list="docList"
        :all-docs="allDocs"
        :search-query="searchQuery"
        :collapsed-tags="collapsedTags"
        :active-tab-id="activeTabId"
        :favorites="favorites"
        @select-method="onSelectMethod"
        @toggle-tag="onToggleTag"
        @toggle-favorite="onToggleFavorite"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { Button } from '@pkg/ui'
import { SearchOutlined, UploadOutlined } from '@ant-design/icons-vue'
import SidebarTree from './SidebarTree.vue'

const props = defineProps<{
  docList: Array<{ id: number; name: string }>
  allDocs: Record<number, any>
  searchQuery: string
  collapsedTags: Set<string>
  activeTabId: string | null
  favorites: Set<string>
  openedTabs: Array<{ id: string; docId: number; path: string; method: string; title: string }>
  visible?: boolean
  isMobile?: boolean
}>()

const emit = defineEmits<{
  'update:searchQuery': [value: string]
  'selectMethod': [event: [number, string, string]]
  'toggleTag': [tagKey: string]
  'toggleFavorite': [tabId: string]
  'import': []
  'focusSearch': []
  'update:visible': [value: boolean]
}>()

const searchInputRef = ref<InstanceType<typeof HTMLInputElement> | null>(null)
const isMobile = computed(() => props.isMobile ?? false)
const visible = computed({
  get: () => props.visible ?? true,
  set: (value: boolean) => emit('update:visible', value)
})

const favoriteTabs = computed(() => {
  return props.openedTabs.filter((tab) => props.favorites.has(tab.id))
})

function onSearchChange(value: string) {
  emit('update:searchQuery', value)
}

function onSelectMethod(event: [number, string, string]) {
  emit('selectMethod', event)
}

function onToggleTag(tagKey: string) {
  emit('toggleTag', tagKey)
}

function onToggleFavorite(tabId: string) {
  emit('toggleFavorite', tabId)
}

function onSelectFavorite(tab: { id: string; docId: number; path: string; method: string }) {
  emit('selectMethod', [tab.docId, tab.path, tab.method])
}

function onImport() {
  emit('import')
}

function focusSearch() {
  searchInputRef.value?.focus()
}

function close() {
  emit('update:visible', false)
}

defineExpose({
  focusSearch
})
</script>

<style scoped lang="scss">
.api-nav-sidebar {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--ice-color-bg-200);
  border-right: 1px solid var(--color-border-base);
}

.api-nav-sidebar-drawer {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: 280px;
  max-width: 85vw;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  background: var(--ice-color-bg-200);
  border-right: 1px solid var(--color-border-base);
}

.sidebar-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-bottom: 1px solid var(--color-border-base);
}

.sidebar-drawer-title {
  font-weight: 600;
}

.sidebar-drawer-body {
  flex: 1;
  overflow-y: auto;
}

.sidebar-drawer-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 999;
}

.drawer-enter-active,
.drawer-leave-active {
  transition: transform 0.25s ease;
}

.drawer-enter-from,
.drawer-leave-to {
  transform: translateX(-100%);
}

.mask-enter-active,
.mask-leave-active {
  transition: opacity 0.25s ease;
}

.mask-enter-from,
.mask-leave-to {
  opacity: 0;
}

.sidebar-header {
  padding: 12px;
  border-bottom: 1px solid var(--color-border-base);
}

.sidebar-search {
  padding: 8px 12px;
}

.sidebar-search-input {
  min-width: 0;
}

.sidebar-favorites {
  border-bottom: 1px solid var(--color-border-base);
  padding: 8px 12px;
}

.sidebar-section-title {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 6px;
}

.favorite-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: var(--radius-xs);
  cursor: pointer;
  transition: background 0.2s;

  &:hover {
    background: var(--ice-color-bg-300);
  }

  &.active {
    background: var(--ice-color-primary-weak);
    color: var(--ice-color-primary);
  }
}

.favorite-method {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: var(--radius-xs);
  line-height: 18px;
  flex-shrink: 0;
}

.method-get { color: #52c41a; }
.method-post { color: #1890ff; }
.method-put { color: #fa8c16; }
.method-delete { color: #ff4d4f; }
.method-patch { color: #722ed1; }
.method-head { color: #13c2c2; }
.method-options { color: #52c41a; }

.favorite-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}

.sidebar-tree {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}
</style>
