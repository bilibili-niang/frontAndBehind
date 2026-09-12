/// <reference types="vite/client" />

/** preload contextBridge 暴露的最小 API 面（与 electron/preload/index.ts 镜像维护） */
interface CodeScopeBridge {
  ping(): Promise<{ pong: boolean; version: string }>
}

interface Window {
  codeScope?: CodeScopeBridge
}
