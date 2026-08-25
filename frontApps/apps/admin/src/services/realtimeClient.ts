export interface RealtimeEvent<T = any> {
  type: 'event'
  key: string
  eventId: string
  sequence: number
  timestamp: number
  data: T
}

type Listener = (event: RealtimeEvent) => void

class RealtimeClient {
  private ws: WebSocket | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private manualDisconnect = false
  private readonly listeners = new Map<string, Set<Listener>>()
  private readonly subscribedKeys = new Set<string>()
  private state: 'idle' | 'connecting' | 'open' | 'closed' = 'idle'

  connect() {
    if (this.ws && [WebSocket.OPEN, WebSocket.CONNECTING].includes(this.ws.readyState)) return
    this.manualDisconnect = false
    this.state = 'connecting'
    const raw = localStorage.getItem('Blade-Auth') || ''
    const token = raw.replace(/^Bearer\s+/i, '')
    const configuredBase = (import.meta as any).env?.VITE_APP_REQUEST_BASE_URL || (import.meta as any).env?.VITE_APP_BASE_API
    const base = configuredBase && /^https?:\/\//.test(configuredBase) ? configuredBase : window.location.origin
    const url = new URL(base.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws/realtime')
    if (token) url.searchParams.set('token', token)
    this.ws = new WebSocket(url.toString())
    this.ws.onopen = () => {
      this.state = 'open'
      this.sendSubscription('subscribe', [...this.subscribedKeys])
    }
    this.ws.onmessage = event => this.handleMessage(event.data)
    this.ws.onclose = () => {
      this.state = 'closed'
      this.ws = null
      if (!this.manualDisconnect) this.scheduleReconnect()
    }
    this.ws.onerror = () => undefined
  }

  disconnect() {
    this.manualDisconnect = true
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.ws?.close()
    this.ws = null
    this.state = 'idle'
  }

  subscribe(key: string, listener: Listener) {
    const set = this.listeners.get(key) || new Set<Listener>()
    set.add(listener)
    this.listeners.set(key, set)
    const wasSubscribed = this.subscribedKeys.has(key)
    this.subscribedKeys.add(key)
    this.connect()
    if (!wasSubscribed) this.sendSubscription('subscribe', [key])
    return () => this.unsubscribe(key, listener)
  }

  unsubscribe(key: string, listener: Listener) {
    const set = this.listeners.get(key)
    if (!set) return
    set.delete(listener)
    if (set.size === 0) {
      this.listeners.delete(key)
      this.subscribedKeys.delete(key)
      this.sendSubscription('unsubscribe', [key])
    }
  }

  getState() {
    return this.state
  }

  private sendSubscription(type: 'subscribe' | 'unsubscribe', keys: string[]) {
    if (!keys.length || this.ws?.readyState !== WebSocket.OPEN) return
    this.ws.send(JSON.stringify({ type, keys }))
  }

  private handleMessage(raw: string) {
    let message: any
    try { message = JSON.parse(raw) } catch { return }
    if (message.type === 'ping') {
      this.ws?.send(JSON.stringify({ type: 'pong' }))
      return
    }
    if (message.type !== 'event' || !message.key) return
    for (const listener of [...(this.listeners.get(message.key) || [])]) listener(message)
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, 3000)
  }
}

export const realtimeClient = new RealtimeClient()
