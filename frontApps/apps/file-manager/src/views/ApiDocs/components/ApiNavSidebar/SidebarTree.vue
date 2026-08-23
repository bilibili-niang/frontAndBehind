<template>
  <div class="sidebar-tree">
    <div v-if="treeData.length === 0" class="sidebar-empty">
      <div v-if="searchQuery" class="sidebar-empty-text">未找到匹配接口</div>
      <div v-else class="sidebar-empty-text">暂无文档</div>
    </div>

    <div v-for="node in treeData" :key="node.key" class="sidebar-service">
      <SidebarTreeNode
        :node="node"
        :collapsed-tags="collapsedTags"
        :active-tab-id="activeTabId"
        :favorites="favorites"
        @select="onSelect"
        @toggle="onToggle"
        @toggle-favorite="onToggleFavorite"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import SidebarTreeNode from './SidebarTreeNode.vue'

const props = defineProps<{
  docList: Array<{ id: number; name: string }>
  allDocs: Record<number, any>
  searchQuery: string
  collapsedTags: Set<string>
  activeTabId: string | null
  favorites: Set<string>
}>()

const emit = defineEmits<{
  selectMethod: [event: [number, string, string]]
  toggle: [tagKey: string]
  'toggle-favorite': [tabId: string]
}>()

const HTTP_METHOD_COLORS: Record<string, string> = {
  get: 'green',
  post: 'blue',
  put: 'orange',
  delete: 'red',
  patch: 'purple',
  head: 'cyan',
  options: 'lime'
}

function buildTagKey(docId: number, tag: string): string {
  return `${docId}:${tag}`
}

const treeData = computed(() => {
  return props.docList.map(doc => {
    const openapiDoc = props.allDocs[doc.id]?.openapiDoc
    const paths = openapiDoc?.paths || {}
    const query = props.searchQuery?.toLowerCase().trim()

    const tagMap = new Map<string, Array<{ path: string; method: string; operation: any }>>()
    Object.entries(paths).forEach(([path, methods]: [string, any]) => {
      Object.entries(methods).forEach(([method, operation]: [string, any]) => {
        const tags: string[] = operation?.tags?.length ? operation.tags : ['default']
        const summary = operation?.summary || path
        const matchText = `${path} ${summary} ${method}`.toLowerCase()
        if (query && !matchText.includes(query)) return
        tags.forEach((tag: string) => {
          if (!tagMap.has(tag)) tagMap.set(tag, [])
          tagMap.get(tag)!.push({ path, method: method.toLowerCase(), operation })
        })
      })
    })

    const children = Array.from(tagMap.entries()).map(([tag, items]) => ({
      key: buildTagKey(doc.id, tag),
      title: tag,
      docId: doc.id,
      tag,
      isLeaf: false,
      count: items.length,
      children: items.map(item => ({
        key: `${doc.id}:${item.path}:${item.method}`,
        title: item.operation?.summary || item.path,
        docId: doc.id,
        path: item.path,
        method: item.method.toUpperCase(),
        isLeaf: true,
        count: 0,
        color: HTTP_METHOD_COLORS[item.method.toLowerCase()] || 'default'
      }))
    }))

    return {
      key: String(doc.id),
      title: doc.name,
      docId: doc.id,
      isLeaf: false,
      count: paths ? Object.keys(paths).length : 0,
      children
    }
  })
})

function onSelect([docId, path, method]: [number, string, string]) {
  emit('selectMethod', [docId, path, method])
}

function onToggle(tagKey: string) {
  emit('toggle', tagKey)
}

function onToggleFavorite(tabId: string) {
  emit('toggle-favorite', tabId)
}
</script>

<style scoped lang="scss">
.sidebar-tree {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sidebar-empty {
  padding: 16px;
  text-align: center;
  color: var(--color-text-secondary);
  font-size: 13px;
}
</style>
