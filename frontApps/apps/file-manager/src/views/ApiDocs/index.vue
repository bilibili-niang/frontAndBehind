<template>
  <div class="api-docs-layout">
    <ApiNavSidebar
      :doc-list="docList"
      :all-docs="allDocs"
      :searchQuery="searchQuery"
      :collapsedTags="collapsedTags"
      :activeTabId="workspace.activeTabId"
      :favorites="favorites"
      :opened-tabs="workspace.openedTabs"
      :visible="sidebarVisible"
      :is-mobile="isMobile"
      @update:searchQuery="searchQuery = $event"
      @selectMethod="onSelectMethod"
      @toggleTag="toggleTag"
      @toggleFavorite="toggleFavorite"
      @import="showImportDialog = true"
      @update:visible="sidebarVisible = $event"
    />

    <main class="api-workspace-wrapper">
      <div v-if="isMobile" class="workspace-mobile-header">
        <Button size="small" @click="openSidebar">
          <template #icon>
            <MenuUnfoldOutlined />
          </template>
        </Button>
        <span class="workspace-mobile-title">API 工作台</span>
      </div>
      <ApiWorkspace
        ref="workspaceRef"
        :all-docs="allDocs"
        :base-url="baseUrl"
        @focus-search="focusSidebarSearch"
      />
    </main>

    <ApiImportDialog
      :open="showImportDialog"
      :confirm-loading="isImporting"
      @update:open="showImportDialog = $event"
      @submit="onImportSubmit"
    />

    <BaseUrlDialog
      :open="showBaseUrlDialog"
      :value="baseUrl"
      :hint="currentDocData?.baseUrl"
      @update:open="showBaseUrlDialog = $event"
      @update:value="baseUrl = $event"
    />

    <DeleteConfirmDialog
      :open="showDeleteDialog"
      :target="deleteTarget"
      :confirm-loading="isDeleting"
      @update:open="showDeleteDialog = $event"
      @confirm="onDeleteConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import { Button } from '@pkg/ui'
import { MenuUnfoldOutlined } from '@ant-design/icons-vue'
import ApiNavSidebar from './components/ApiNavSidebar/index.vue'
import ApiWorkspace from './components/ApiWorkspace/index.vue'
import ApiImportDialog from './components/ApiImportDialog/index.vue'
import BaseUrlDialog from './components/BaseUrlDialog/index.vue'
import DeleteConfirmDialog from './components/DeleteConfirmDialog/index.vue'
import { useApiDocManager } from './composables/useApiDocManager'
import { useApiDebugRequest } from './composables/useApiDebugRequest'
import { getServerUrl, normalizeBaseUrl } from './composables/useApiDocParser'
import { BREAKPOINTS } from '@/composables/useThemeManager'

const manager = useApiDocManager()
const debugRequest = useApiDebugRequest()

const sidebarRef = ref<InstanceType<typeof ApiNavSidebar> | null>(null)
const workspaceRef = ref<InstanceType<typeof ApiWorkspace> | null>(null)

const {
  workspace,
  docList,
  allDocs,
  collapsedTags,
  favorites,
  searchQuery,
  baseUrl,
  currentDocData,
  loadDocList,
  toggleTag,
  toggleFavorite
} = manager

const isMobile = ref(false)
const sidebarVisible = ref(true)

const showImportDialog = ref(false)
const showBaseUrlDialog = ref(false)
const showDeleteDialog = ref(false)
const deleteTarget = ref<{ id: number; name: string } | null>(null)
const isImporting = ref(false)
const isDeleting = ref(false)

function checkMobile() {
  isMobile.value = window.innerWidth < BREAKPOINTS.lg
  sidebarVisible.value = !isMobile.value
}

function onSelectMethod([docId, path, method]: [number, string, string]) {
  workspaceRef.value?.selectMethod(docId, path, method)
}

function focusSidebarSearch() {
  if (!isMobile.value) {
    sidebarRef.value?.focusSearch()
  } else {
    sidebarVisible.value = true
    nextTick(() => {
      sidebarRef.value?.focusSearch()
    })
  }
}

function openSidebar() {
  sidebarVisible.value = true
}

function onImportSubmit(_name: string, _files: any[]) {
  showImportDialog.value = false
  loadDocList()
}

async function onDeleteConfirm(id: number) {
  isDeleting.value = true
  try {
    await manager.confirmDelete(id)
  } finally {
    isDeleting.value = false
    showDeleteDialog.value = false
    deleteTarget.value = null
  }
}

function handleResize() {
  checkMobile()
}

onMounted(async () => {
  await loadDocList()
  checkMobile()
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<style scoped lang="scss">
.api-docs-layout {
  display: flex;
  height: 100%;
  min-height: 0;
}

.api-workspace-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.workspace-mobile-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--color-border-base);
  background: var(--ice-color-bg-200);
}

.workspace-mobile-title {
  font-weight: 600;
  font-size: 14px;
}
</style>
