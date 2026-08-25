export type RealtimeClientMessage =
  | { type: 'subscribe'; requestId?: string; keys: string[] }
  | { type: 'unsubscribe'; requestId?: string; keys: string[] }
  | { type: 'pong' }

export interface RealtimeEvent<T = unknown> {
  type: 'event'
  key: string
  eventId: string
  sequence: number
  timestamp: number
  data: T
}

export interface RealtimeAck {
  type: 'subscribed' | 'unsubscribed'
  requestId?: string
  keys: string[]
}

export interface RealtimeError {
  type: 'error'
  requestId?: string
  code: string
  message: string
}

export type RealtimeServerMessage = RealtimeEvent | RealtimeAck | RealtimeError | { type: 'ping'; timestamp: number }

export interface RealtimePublishEvent<T = unknown> {
  key: string
  data: T
}
