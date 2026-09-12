/**
 * preload：contextBridge 最小 API 面（F4：面越小越好，按需增加，与 F4 白名单镜像）。
 */
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('codeScope', {
  ping: (): Promise<{ pong: boolean; version: string }> =>
    ipcRenderer.invoke('cs:ping'),
})
