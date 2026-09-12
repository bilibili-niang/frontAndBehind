/// <reference types="vite/client" />

/** preload contextBridge 暴露面（与 electron/preload/index.ts 镜像维护；F4 §4.2） */
interface AnalyzeProgressPayload {
  stage: 'parse' | 'symbols' | 'references' | 'analysis' | 'persist'
  current: number
  total: number
  file?: string
}

interface AnalyzeFinishedPayload {
  jobId: string
  result: {
    stats: {
      files: number
      symbols: number
      edges: number
      skippedParse: number
      issues: { unreferencedFile: number; unreferencedExport: number; cycle: number }
    }
  }
}

interface EngineHealthPayload {
  state: 'normal' | 'recovering' | 'breaker-open' | 'oom-abort'
  crashCount?: number
  lastError?: string
}

interface CodeScopeBridge {
  project: {
    selectDirectory(): Promise<{ opened: boolean; path?: string }>
  }
  analyze: {
    start(options: {
      projectRoot: string
      respectGitignore?: boolean
      customExclude?: string[]
      customInclude?: string[]
      entries?: string[]
    }): Promise<{ jobId: string }>
    cancel(): Promise<{ ok: boolean; cancelled: boolean }>
    onProgress(jobId: string, handler: (progress: AnalyzeProgressPayload) => void): void
    onFinish(jobId: string, handler: (payload: AnalyzeFinishedPayload) => void): void
  }
  config: {
    get(req: {
      scope: 'settings' | 'projects' | 'project-state'
      projectPath?: string
      keys?: string[]
    }): Promise<{ values: Record<string, unknown> }>
    set(req: {
      scope: 'settings' | 'projects' | 'project-state'
      projectPath?: string
      patch: Record<string, unknown>
    }): Promise<{ ok: boolean; reason?: string }>
  }
  engine: {
    onHealth(handler: (payload: EngineHealthPayload) => void): void
  }
  system: {
    openPath(p: string): Promise<{ opened: boolean }>
    openExternal(url: string): Promise<{ opened: boolean }>
  }
}

interface Window {
  codeScope?: CodeScopeBridge
}
