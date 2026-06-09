import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { searchApi } from '@/api'

/**
 * 文件分类统计
 */
export interface FileCounts {
  all: number
  images: number
  videos: number
  audio: number
  documents: number
  code: number
  archives: number
  executables: number
  other: number
}

/**
 * 索引进度状态管理 Store
 * 全局管理文件索引进度，所有页面共享同一状态
 */
export const useIndexingStore = defineStore('indexing', () => {
  // ==================== State ====================

  /**
   * 是否正在索引
   */
  const isIndexing = ref(false)

  /**
   * 当前已索引文件数
   */
  const currentFile = ref(0)

  /**
   * 总文件数
   */
  const totalFiles = ref(0)

  /**
   * 当前正在索引的文件路径
   */
  const currentPath = ref('')

  const isPolling = ref(false)

  /**
   * 文件分类统计
   */
  const fileCounts = ref<FileCounts>({
    all: 0,
    images: 0,
    videos: 0,
    audio: 0,
    documents: 0,
    code: 0,
    archives: 0,
    executables: 0,
    other: 0
  })

  // ==================== Getters ====================

  /**
   * 计算进度百分比
   */
  const progress = computed(() => {
    if (totalFiles.value === 0) return 0
    return (currentFile.value / totalFiles.value) * 100
  })

  /**
   * 进度文本显示
   */
  const progressText = computed(() => {
    return `${currentFile.value} / ${totalFiles.value}`
  })

  // ==================== Actions ====================

  let ws: WebSocket | null = null
  let wsReconnectTimer: number | null = null

  /** 是否显式断开（中止自动重连） */
  let manualDisconnect = false

  function applyProgress(payload: any) {
    isIndexing.value = Boolean(payload?.isIndexing)
    currentFile.value = Number(payload?.currentFile) || 0
    totalFiles.value = Number(payload?.totalFiles) || 0
    currentPath.value = String(payload?.currentPath || '')
  }

  function normalizeProgressPayload(raw: any): any {
    if (!raw || typeof raw !== 'object') return raw

    // 兼容透传事件格式: { type: 'custom', event: 'file-changed', data: {...} }
    const nested = raw.data && typeof raw.data === 'object' ? raw.data : raw

    return {
      isIndexing: nested.isIndexing ?? nested.indexing ?? true,
      currentFile: nested.currentFile ?? nested.current ?? nested.indexedCount ?? 0,
      totalFiles: nested.totalFiles ?? nested.total ?? 0,
      currentPath: nested.currentPath ?? nested.path ?? nested.file ?? '',
      progress: nested.progress ?? 0,
      event: raw.event || nested.event || 'progress'
    }
  }

  function getWsUrl(): string {
    const envBase = (import.meta as any)?.env?.VITE_API_BASE_URL as string | undefined
    if (envBase) {
      try {
        const base = new URL(envBase)
        return `${base.protocol === 'https:' ? 'wss:' : 'ws:'}//${base.host}/ws/indexing-progress`
      } catch {
        // ignore invalid env url and fallback below
      }
    }

    // 未配置 API_BASE 时，兜底直连本机后端，避免误连到前端开发服务器 WebSocket
    if (window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      return `${wsProtocol}//${window.location.hostname}:30999/ws/indexing-progress`
    }

    return 'ws://localhost:30999/ws/indexing-progress'
  }

  function clearReconnectTimer() {
    if (wsReconnectTimer) {
      clearTimeout(wsReconnectTimer)
      wsReconnectTimer = null
    }
  }

  function connectWebSocket() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return
    }
    manualDisconnect = false
    clearReconnectTimer()
    const wsUrl = getWsUrl()
    try {
      // console.info('[IndexingWS] connecting:', wsUrl)
      ws = new WebSocket(wsUrl)
      ws.onopen = () => {
        // console.info('[IndexingWS] connected:', wsUrl)
      }
      ws.onmessage = (event) => {
        try {
          const payload = normalizeProgressPayload(JSON.parse(String(event.data || '{}')))
          applyProgress(payload)
          if (payload?.event === 'complete' || payload?.event === 'stop' || payload?.event === 'error') {
            stopPolling()
            refreshFileCounts()
            // 索引结束：主动断开 WS，停止重连循环
            disconnectWebSocket()
          }
        } catch {
          // ignore malformed payload
        }
      }
      ws.onclose = () => {
        // console.warn('[IndexingWS] closed, reconnect in 1500ms:', wsUrl)
        ws = null
        // 仅当非显式断开 且 仍在索引中时才自动重连
        if (manualDisconnect || !isIndexing.value) return
        wsReconnectTimer = window.setTimeout(() => {
          connectWebSocket()
        }, 1500)
      }
      ws.onerror = (event) => {
        console.error('[IndexingWS] error:', wsUrl, event)
      }
    } catch {
      console.error('[IndexingWS] create failed:', wsUrl)
      wsReconnectTimer = window.setTimeout(() => {
        connectWebSocket()
      }, 1500)
    }
  }
  function startPolling() { isPolling.value = true }
  function stopPolling() { isPolling.value = false }

  function disconnectWebSocket() {
    manualDisconnect = true
    clearReconnectTimer()
    if (ws) {
      ws.close()
      ws = null
    }
  }

  /**
   * 开始索引
   * @param drives - 驱动器列表
   */
  async function startIndexing(paths: string[]) {
    try {
      await searchApi.startIndexing(paths)
      connectWebSocket()
    } catch (error) {
      console.error('[IndexingStore] Failed to start indexing:', error)
      throw error
    }
  }

  /**
   * 停止索引
   */
  async function stopIndexing() {
    try {
      await searchApi.stopIndexing()
      stopPolling()
    } catch (error) {
      console.error('[IndexingStore] Failed to stop indexing:', error)
      throw error
    }
  }

  /**
   * 清除所有索引数据（仅清除，不自动扫描）
   */
  async function clearIndex() {
    try {
      await searchApi.clearIndex()
    } catch (error) {
      console.error('[IndexingStore] Failed to clear index:', error)
      throw error
    }
  }

  /**
   * 刷新文件分类统计
   */
  async function refreshFileCounts() {
    try {
      const counts = await searchApi.getFileCounts()
      fileCounts.value = {
        all: counts.all || 0,
        images: counts.images || 0,
        videos: counts.videos || 0,
        audio: counts.audio || 0,
        documents: counts.documents || 0,
        code: counts.code || 0,
        archives: counts.archives || 0,
        executables: counts.executables || 0,
        other: counts.other || 0
      }
    } catch (error) {
      console.error('[IndexingStore] Failed to refresh file counts:', error)
    }
  }

  async function checkStatus() {
    const currentProgress = await searchApi.getIndexingProgress()
    applyProgress(currentProgress)
    return currentProgress
  }

  /**
   * 初始化 Store
   * 检查当前状态，如果正在索引则启动轮询
   */
  async function initialize() {
    connectWebSocket()
    // 同时刷新文件统计
    await refreshFileCounts()
  }

  return {
    // State
    isIndexing,
    currentFile,
    totalFiles,
    currentPath,
    isPolling,
    fileCounts,
    // Getters
    progress,
    progressText,
    // Actions
    startPolling,
    stopPolling,
    startIndexing,
    stopIndexing,
    clearIndex,
    checkStatus,
    refreshFileCounts,
    initialize,
    connectWebSocket,
    disconnectWebSocket
  }
})
