import { defineStore } from 'pinia'
import { ref, onUnmounted } from 'vue'
import { notificationApi, type NotificationMessage } from '@/api'

/**
 * 通知中心状态管理
 */
export const useNotificationStore = defineStore('notifications', () => {
  const messages = ref<NotificationMessage[]>([])
  const unreadCount = ref(0)
  const total = ref(0)
  const current = ref(1)
  const loading = ref(false)
  const drawerVisible = ref(false)

  // ==================== WebSocket ====================
  let ws: WebSocket | null = null
  let wsReconnectTimer: number | null = null
  let manualDisconnect = false

  function getWsUrl(): string {
    const envBase = (import.meta as any)?.env?.VITE_API_BASE_URL as string | undefined
    if (envBase) {
      try {
        const base = new URL(envBase)
        return `${base.protocol === 'https:' ? 'wss:' : 'ws:'}//${base.host}/ws/notifications`
      } catch {
        // ignore invalid env url and fallback below
      }
    }

    // 未配置 API_BASE 时，兜底直连本机后端
    if (window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      return `${wsProtocol}//${window.location.hostname}:30999/ws/notifications`
    }

    return 'ws://localhost:30999/ws/notifications'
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
      ws = new WebSocket(wsUrl)
      ws.onopen = () => {
        console.info('[NotificationWS] connected:', wsUrl)
      }
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data || '{}'))
          // 只处理 type === 'notification' 的消息
          if (data?.type === 'notification' && typeof data.unreadCount === 'number') {
            unreadCount.value = data.unreadCount
          }
        } catch {
          // ignore malformed payload
        }
      }
      ws.onclose = () => {
        console.warn('[NotificationWS] closed, reconnect in 3000ms')
        ws = null
        // 非显式断开时自动重连
        if (manualDisconnect) return
        wsReconnectTimer = window.setTimeout(() => {
          connectWebSocket()
        }, 3000)
      }
      ws.onerror = (event) => {
        console.error('[NotificationWS] error:', wsUrl, event)
      }
    } catch {
      console.error('[NotificationWS] create failed:', wsUrl)
      wsReconnectTimer = window.setTimeout(() => {
        connectWebSocket()
      }, 3000)
    }
  }

  function disconnectWebSocket() {
    manualDisconnect = true
    clearReconnectTimer()
    if (ws) {
      ws.close()
      ws = null
    }
  }

  /**
   * 加载通知列表
   */
  async function fetchMessages(page = 1, pageSize = 20) {
    loading.value = true
    try {
      const res = await notificationApi.getList({ page, pageSize })
      if (res.success) {
        messages.value = res.records
        total.value = res.total
        current.value = res.current
        unreadCount.value = res.unreadCount
      }
    } catch (error) {
      console.error('[NotificationStore] 获取通知列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  /**
   * 刷新未读数
   */
  async function refreshUnreadCount() {
    try {
      const res = await notificationApi.getUnreadCount()
      if (res.success) {
        unreadCount.value = res.unreadCount
      }
    } catch (error) {
      console.error('[NotificationStore] 获取未读数失败:', error)
    }
  }

  /**
   * 标记单条已读
   */
  async function markRead(id: number) {
    try {
      await notificationApi.markRead(id)
      const item = messages.value.find((m) => m.id === id)
      if (item && !item.is_read) {
        item.is_read = true
        unreadCount.value = Math.max(0, unreadCount.value - 1)
      }
    } catch (error) {
      console.error('[NotificationStore] 标记已读失败:', error)
    }
  }

  /**
   * 全部标记已读
   */
  async function markAllRead() {
    try {
      await notificationApi.markAllRead()
      messages.value.forEach((m) => {
        m.is_read = true
      })
      unreadCount.value = 0
    } catch (error) {
      console.error('[NotificationStore] 批量标记已读失败:', error)
    }
  }

  /**
   * 清空已读
   */
  async function clearRead() {
    try {
      await notificationApi.clearRead()
      messages.value = messages.value.filter((m) => !m.is_read)
      await fetchMessages(current.value)
    } catch (error) {
      console.error('[NotificationStore] 清空已读失败:', error)
    }
  }

  /**
   * 打开/关闭抽屉
   */
  function toggleDrawer() {
    drawerVisible.value = !drawerVisible.value
    if (drawerVisible.value) {
      fetchMessages()
    }
  }

  function openDrawer() {
    drawerVisible.value = true
    fetchMessages()
  }

  function closeDrawer() {
    drawerVisible.value = false
  }

  /**
   * 启动轮询（现改为 WebSocket 接收）
   * 初始化时调用，建立 WebSocket 连接
   */
  function startPolling() {
    // 首次连接 WebSocket
    connectWebSocket()
    // 同时立即获取一次未读数（WebSocket 连接成功前的兜底）
    refreshUnreadCount()
  }

  /**
   * 停止轮询（断开 WebSocket 连接）
   */
  function stopPolling() {
    disconnectWebSocket()
  }

  return {
    messages,
    unreadCount,
    total,
    current,
    loading,
    drawerVisible,
    fetchMessages,
    refreshUnreadCount,
    markRead,
    markAllRead,
    clearRead,
    toggleDrawer,
    openDrawer,
    closeDrawer,
    startPolling,
    stopPolling
  }
})