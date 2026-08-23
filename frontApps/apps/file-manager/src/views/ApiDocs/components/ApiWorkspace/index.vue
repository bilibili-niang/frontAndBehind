<template>
  <div class="api-workspace">
    <div class="workspace-tabs">
      <InterfaceTabs
        :tabs="tabs"
        :active-tab-id="activeTabId"
        @select="workspace.setActiveTab"
        @close="workspace.closeTab"
      />
    </div>

    <div v-if="activeTab" class="workspace-body">
      <RequestHeader
        :method="method"
        :base-url="baseUrl"
        :path="path"
        :is-executing="isExecuting"
        @update:base-url="updateDebugState('baseUrl', $event)"
        @send="onSend"
      />

      <RequestEditor
        :method="method"
        :url="requestUrl"
        :parameters="parameters"
        :path-params="pathParams"
        :query="query"
        :headers="headers"
        :auth="auth"
        :body="body"
        :is-executing="isExecuting"
        @update:method="updateDebugState('method', $event)"
        @update:path-params="updateDebugState('pathParams', $event)"
        @update:query="updateDebugState('query', $event)"
        @update:headers="updateDebugState('headers', $event)"
        @update:auth="updateDebugState('auth', $event)"
        @update:body="updateDebugState('body', $event)"
        @execute="onSend"
        @cancel="cancel"
      />

      <ResponseSection :response="response" :error="error" />
    </div>

    <div v-else class="workspace-empty">
      <div class="workspace-empty-text">选择左侧接口开始调试</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, watch, onMounted, onUnmounted } from 'vue'
import InterfaceTabs from './InterfaceTabs.vue'
import RequestHeader from './RequestHeader.vue'
import RequestEditor from '../RequestEditor/index.vue'
import ResponseSection from './ResponseSection.vue'
import { useApiDocWorkspace } from '@/views/ApiDocs/composables/useApiDocWorkspace'
import { useApiDebugRequest } from '@/views/ApiDocs/composables/useApiDebugRequest'
import { getServerUrl, normalizeBaseUrl } from '@/views/ApiDocs/composables/useApiDocParser'

const props = defineProps<{
  allDocs: Record<number, { openapiDoc: any; baseUrl: string }>
  baseUrl: string
}>()

const emit = defineEmits<{
  'focusSearch': []
}>()

const workspace = useApiDocWorkspace()
const debugRequest = useApiDebugRequest()

const tabs = computed(() => workspace.openedTabs.value)
const activeTabId = computed(() => workspace.activeTabId.value)
const activeTab = computed(() => workspace.activeTab.value)

const method = computed(() => debugRequest.selectedMethod.value)
const path = computed(() => debugRequest.selectedPath.value)
const requestUrl = computed(() => debugRequest.requestUrl.value)
const isExecuting = computed(() => debugRequest.isExecuting.value)
const parameters = computed(() => debugRequest.parameters.value)
const pathParams = computed(() => debugRequest.pathParams.value)
const query = computed(() => debugRequest.query.value)
const headers = computed(() => debugRequest.headers.value)
const auth = computed(() => debugRequest.auth.value)
const body = computed(() => debugRequest.body.value)
const response = computed(() => debugRequest.response.value)
const error = computed(() => debugRequest.error.value)

watch(activeTabId, (tabId) => {
  if (!tabId) return
  const tab = workspace.openedTabs.value.find((item) => item.id === tabId)
  if (!tab) return
  const doc = props.allDocs[tab.docId]
  if (!doc) return
  const operation = doc.openapiDoc?.paths?.[tab.path]?.[tab.method.toLowerCase()]
  if (operation) {
    debugRequest.selectOperation(doc.openapiDoc, tab.path, tab.method, tab.docId)
    debugRequest.setBaseUrl(normalizeBaseUrl(props.baseUrl || getServerUrl(doc.openapiDoc) || ''))
  }
})

function updateDebugState(field: string, value: any) {
  if (!activeTabId.value) return
  const next = {
    method: method.value,
    path: path.value,
    baseUrl: props.baseUrl,
    query: query.value,
    pathParams: pathParams.value,
    headers: headers.value,
    auth: auth.value,
    body: body.value,
    [field]: value
  }
  workspace.setDebugState(activeTabId.value, next)
}

function onSend() {
  if (!activeTab.value) return
  debugRequest.execute(activeTab.value.docId)
}

function cancel() {
  debugRequest.cancel()
}

function selectMethod(docId: number, path: string, method: string) {
  workspace.setActiveService(docId)
  workspace.openMethod(docId, path, method)
}

function handleKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    emit('focusSearch')
  }
  if (event.key === 'Escape' && activeTabId.value) {
    workspace.closeTab(activeTabId.value)
  }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && activeTab.value) {
    event.preventDefault()
    onSend()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})

defineExpose({
  selectMethod
})
</script>

<style scoped lang="scss">
.api-workspace {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--ice-color-bg-100);
}

.workspace-tabs {
  border-bottom: 1px solid var(--color-border-base);
  background: var(--ice-color-bg-200);
}

.workspace-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacing-md);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.workspace-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-secondary);
}

.workspace-empty-text {
  font-size: 14px;
}
</style>
