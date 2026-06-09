import {
  configApi,
  fileApi,
  historyApi,
  searchApi,
  type ExcludeRuleFormPayload,
  type LocalExcludeRule
} from '@/api'

export const searchHistoryApi = {
  getHistory(type?: string, limit = 20) {
    return historyApi.getHistory(type, limit)
  },
  addHistory(query: string, searchType: string, resultCount: number) {
    return historyApi.addHistory({ query, searchType: searchType as 'filename' | 'content', resultCount })
  },
  deleteHistory(id: number) {
    return historyApi.deleteHistory(id)
  },
  clearHistory() {
    return historyApi.clearHistory()
  }
}

export const debugLogApi = {
  addLog(component: string, message: string, data?: any) {
    return configApi.addDebugLog({ component, message, data })
  }
}

export const excludeRulesApi = {
  getRules() {
    return configApi.getExcludeRules()
  },
  addRule(rule: ExcludeRuleFormPayload) {
    return configApi.addExcludeRule(rule)
  },
  updateRule(id: number, updates: Partial<LocalExcludeRule>) {
    return configApi.updateExcludeRule(id, updates)
  },
  deleteRule(id: number) {
    return configApi.deleteExcludeRule(id)
  }
}

export const apiService = {
  searchFiles(query: string, page: number, pageSize: number, options?: any) {
    return searchApi.searchFiles(query, page, pageSize, options)
  },
  searchFileContent(keyword: string, page: number, pageSize: number) {
    return searchApi.searchFileContent(keyword, page, pageSize)
  },
  getFilesByCategory(category: string, page: number, pageSize: number) {
    return searchApi.getFilesByCategory(category, page, pageSize)
  },
  startIndexing(drives: string[]) {
    return searchApi.startIndexing(drives)
  },
  stopIndexing() {
    return searchApi.stopIndexing()
  },
  getIndexingProgress() {
    return searchApi.getIndexingProgress()
  },
  getContentIndexStats() {
    return searchApi.getContentIndexStats()
  },
  getFileCounts() {
    return searchApi.getFileCounts()
  },
  loadConfig() {
    return configApi.loadConfig()
  },
  saveConfig(config: any) {
    return configApi.saveConfig(config)
  },
  testDatabaseConnection(config: any) {
    return configApi.testDatabaseConnection(config)
  },
  openFile(filePath: string) {
    return fileApi.openFile(filePath)
  },
  parseDocx(filePath: string) {
    return fileApi.parseDocx(filePath)
  },
  saveFile(filePath: string, content: string) {
    return fileApi.saveFile(filePath, content)
  },
  healthCheck() {
    return configApi.healthCheck()
  }
}
