export interface ClipboardItem {
  content: string;
  type: 'text' | 'image' | 'files';
  sourceApp: string;
  timestamp: number;
}

export interface ElectronAPI {
  isElectron: boolean;
  windowMinimize: () => Promise<void>;
  windowMaximize: () => Promise<void>;
  windowClose: () => Promise<void>;
  windowIsMaximized: () => Promise<boolean>;
  onClipboardChange: (callback: (data: ClipboardItem) => void) => void;
  writeClipboardText: (text: string) => Promise<any>;
  removeClipboardListener: (channel: string) => void;
  // 历史索引 IPC 已移除（startIndex/stopIndex/getIndexingProgress/searchFileContent/getIndexStatus/getContentIndexStats）。
  searchFiles: (query: string, page: number, pageSize: number, options?: any) => Promise<any>;
  getFilesByCategory: (category: string, page: number, pageSize: number) => Promise<any>;
  getFileCounts: () => Promise<any>;
  getDirectorySuggestions: (keyword: string, limit: number) => Promise<any>;
  calculateHash: (filePath: string) => Promise<any>;
  loadConfig: () => Promise<any>;
  saveConfig: (config: any) => Promise<any>;
  testDatabaseConnection: (config: any) => Promise<any>;
  openFile: (filePath: string) => Promise<any>;
  parseDocx: (filePath: string) => Promise<any>;
  saveFile: (filePath: string, content: string) => Promise<any>;
  showItemInFolder: (filePath: string) => Promise<any>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export {};
