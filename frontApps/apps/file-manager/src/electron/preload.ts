import { contextBridge, ipcRenderer } from 'electron'

// Deprecated: 手动索引功能已移除，使用 Everything 实时搜索
// 此文件仅供参考，实际使用的是 preload.cjs

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  // Deprecated: 索引相关监听器已移除
  // onIndexProgress: ...,
  // onIndexComplete: ...,
  onError: (callback: (data: any) => void) => {
    ipcRenderer.on('error', (_event, data) => callback(data))
  },
  // Deprecated: startIndex/stopIndex 已移除
  searchFiles: (query: string, page: number, pageSize: number, options?: any) =>
    ipcRenderer.invoke('search-files', query, page, pageSize, options),
  getFilesByCategory: (category: string, page: number, pageSize: number) =>
    ipcRenderer.invoke('get-files-by-category', category, page, pageSize),
  getFileCounts: () => ipcRenderer.invoke('get-file-counts'),
  saveConfig: (config: any) => ipcRenderer.invoke('save-config', config),
  loadConfig: () => ipcRenderer.invoke('load-config'),
  testDatabaseConnection: (config: any) => ipcRenderer.invoke('test-database-connection', config),
  openFile: (filePath: string) => ipcRenderer.invoke('open-file', filePath),
  showItemInFolder: (filePath: string) => ipcRenderer.invoke('show-item-in-folder', filePath),
  pickDirectory: () => ipcRenderer.invoke('pick-directory')
})
