import { ref, computed } from 'vue'

export interface WorkspaceTab {
  id: string
  docId: number
  path: string
  method: string
  title: string
  closable: boolean
}

export interface WorkspaceState {
  activeServiceId: number | null
  openedTabs: WorkspaceTab[]
  activeTabId: string | null
  tabDebugStates: Map<string, any>
  favorites: Set<string>
  collapsedTags: Set<string>
}

export function useApiDocWorkspace() {
  const activeServiceId = ref<number | null>(null)
  const openedTabs = ref<WorkspaceTab[]>([])
  const activeTabId = ref<string | null>(null)
  const tabDebugStates = ref(new Map<string, any>())
  const favorites = ref(new Set<string>())
  const collapsedTags = ref(new Set<string>())

  const activeTab = computed<WorkspaceTab | null>(() => {
    if (!activeTabId.value) return null
    return openedTabs.value.find(tab => tab.id === activeTabId.value) || null
  })

  function buildTabId(docId: number, path: string, method: string): string {
    return `${docId}:${path}:${method}`
  }

  function openMethod(docId: number, path: string, method: string, title?: string) {
    const tabId = buildTabId(docId, path, method)
    const existing = openedTabs.value.find(tab => tab.id === tabId)
    if (existing) {
      activeTabId.value = tabId
      return
    }
    const newTab: WorkspaceTab = {
      id: tabId,
      docId,
      path,
      method: method.toUpperCase(),
      title: title || path,
      closable: true
    }
    openedTabs.value = [...openedTabs.value, newTab]
    activeTabId.value = tabId
  }

  function closeTab(tabId: string) {
    const index = openedTabs.value.findIndex(tab => tab.id === tabId)
    if (index === -1) return
    const nextTabs = openedTabs.value.filter(tab => tab.id !== tabId)
    openedTabs.value = nextTabs
    if (activeTabId.value === tabId) {
      if (nextTabs.length === 0) {
        activeTabId.value = null
      } else if (index >= nextTabs.length) {
        activeTabId.value = nextTabs[nextTabs.length - 1].id
      } else {
        activeTabId.value = nextTabs[index].id
      }
    }
  }

  function setActiveTab(tabId: string | null) {
    activeTabId.value = tabId
  }

  function setActiveService(serviceId: number | null) {
    activeServiceId.value = serviceId
  }

  function toggleFavorite(tabId: string) {
    const next = new Set(favorites.value)
    if (next.has(tabId)) {
      next.delete(tabId)
    } else {
      next.add(tabId)
    }
    favorites.value = next
  }

  function toggleCollapsedTag(tagKey: string) {
    const next = new Set(collapsedTags.value)
    if (next.has(tagKey)) {
      next.delete(tagKey)
    } else {
      next.add(tagKey)
    }
    collapsedTags.value = next
  }

  function getDebugState(tabId: string) {
    return tabDebugStates.value.get(tabId) || null
  }

  function setDebugState(tabId: string, state: any) {
    const next = new Map(tabDebugStates.value)
    next.set(tabId, state)
    tabDebugStates.value = next
  }

  function clearTabsByService(docId: number) {
    const remaining = openedTabs.value.filter(tab => tab.docId !== docId)
    openedTabs.value = remaining
    if (!remaining.find(tab => tab.id === activeTabId.value)) {
      activeTabId.value = remaining.length > 0 ? remaining[0].id : null
    }
  }

  function reset() {
    activeServiceId.value = null
    openedTabs.value = []
    activeTabId.value = null
    tabDebugStates.value = new Map()
    favorites.value = new Set()
    collapsedTags.value = new Set()
  }

  return {
    activeServiceId,
    openedTabs,
    activeTabId,
    tabDebugStates,
    favorites,
    collapsedTags,
    activeTab,
    openMethod,
    closeTab,
    setActiveTab,
    setActiveService,
    toggleFavorite,
    toggleCollapsedTag,
    getDebugState,
    setDebugState,
    clearTabsByService,
    reset
  }
}
