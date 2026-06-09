type IndexingProgressPayload = {
  isIndexing: boolean
  progress: number
  currentPath: string
  currentFile: number
  totalFiles: number
  event: 'start' | 'progress' | 'complete' | 'stop' | 'error'
  timestamp: number
  message?: string
}

type Listener = (payload: IndexingProgressPayload) => void

const listeners = new Set<Listener>()

export function subscribeIndexingProgress(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function publishIndexingProgress(payload: IndexingProgressPayload): void {
  for (const listener of listeners) {
    try {
      listener(payload)
    } catch {
      // ignore listener errors
    }
  }
}
