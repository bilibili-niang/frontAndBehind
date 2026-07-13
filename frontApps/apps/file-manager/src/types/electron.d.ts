/**
 * Electron API 类型声明
 */

export interface ElectronAPI {
  // 搜索
  searchFiles: (query: string, page: number, pageSize: number, options?: any) => Promise<any>
  searchFileContent: (query: string, page: number, pageSize: number) => Promise<any>

  // 文件操作
  openFile: (path: string) => Promise<void>
  openFileLocation: (path: string) => Promise<void>
  deleteFile: (path: string) => Promise<boolean>
  showItemInFolder: (path: string) => Promise<{ success: boolean; message?: string }>
  pickDirectory: () => Promise<{ success: boolean; canceled?: boolean; path?: string; error?: string }>

  // 配置
  loadConfig: () => Promise<any>
  saveConfig: (config: any) => Promise<boolean>
  testDatabaseConnection: (config: any) => Promise<{ success: boolean; message?: string }>

  // 历史记录
  getSearchHistory: (limit: number, type?: string) => Promise<any>
  addSearchHistory: (query: string, searchType: string, resultCount: number) => Promise<any>
  deleteSearchHistory: (id: number) => Promise<any>
  clearSearchHistory: () => Promise<any>

  // 索引 (deprecated - using Everything directly)
  // startIndex: (drives: string[]) => Promise<any>
  // stopIndex: () => Promise<any>
  // getIndexingProgress: () => Promise<any>
  onIndexProgress: (callback: (data: any) => void) => void
  onIndexComplete: (callback: (data: any) => void) => void
  onError: (callback: (error: any) => void) => void

  // 预览
  parseDocx: (path: string) => Promise<any>
  saveFile: (path: string, content: string) => Promise<any>
  readFile: (path: string) => Promise<{ success: boolean; content?: string; error?: string }>

  // 剪贴板
  writeClipboardText: (text: string) => Promise<boolean>
  onClipboardChange: (callback: (data: any) => void) => void
  removeClipboardListener: () => void

  // 排除规则
  getExcludeRules: () => Promise<any>
  addExcludeRule: (rule: any) => Promise<any>
  updateExcludeRule: (id: number, updates: any) => Promise<any>
  deleteExcludeRule: (id: number) => Promise<any>

  // 窗口控制
  windowMinimize: () => Promise<void>
  windowMaximize: () => Promise<void>
  windowClose: () => Promise<void>
  windowIsMaximized: () => Promise<boolean>
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

export {}
