type NotificationPayload = {
  unreadCount: number
  event: 'created' | 'read' | 'read-all' | 'cleared'
  timestamp: number
}

type Listener = (payload: NotificationPayload) => void

const listeners = new Set<Listener>()

export function subscribeNotification(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function publishNotification(payload: NotificationPayload): void {
  for (const listener of listeners) {
    try {
      listener(payload)
    } catch {
      // ignore listener errors
    }
  }
}
