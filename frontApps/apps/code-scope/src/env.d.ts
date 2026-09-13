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

interface IssuesSummaryPayload {
  indexVersion: string
  stale: boolean
  categories: { type: string; total: number; confirmed: number; suspect: number; enabled: boolean }[]
}

interface IssueItemPayload {
  id: string
  kind: string
  level: 'confirmed' | 'suspect'
  reason: string
  name: string
  filePath: string
  position?: { line: number; character: number }
  refCount: number
  dynamicRefCount: number
  dynamicRefs: { filePath: string; position: { line: number; character: number }; snippet: string }[]
}

interface IssuesQueryPayload {
  records: IssueItemPayload[]
  total: number
  page: number
  size: number
  dirOptions: string[]
}

interface GraphQueryPayload {
  nodes: { id: string; label: string; dir: string; reachability: string }[]
  edges: { source: string; target: string; weight: number }[]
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
  issues: {
    summary(): Promise<IssuesSummaryPayload>
    query(req: {
      type: string
      level?: string
      keyword?: string
      page: number
      size: number
    }): Promise<IssuesQueryPayload>
  }
  graph: {
    query(): Promise<GraphQueryPayload>
  }
  file: {
    read(req: { projectRoot: string; filePath: string }): Promise<{ content: string; lines: number }>
  }
  refs: {
    query(targetId: string): Promise<{ records: { from: string; to: string; kind: string; fromFile: string }[] }>
  }
  index: {
    info(projectPath?: string): Promise<unknown>
    clear(): Promise<unknown>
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
