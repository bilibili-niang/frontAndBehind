export interface WindowState {
  id: number
  width: number
  height: number
  x: number
  y: number
  isMaximized: boolean
  isFullscreen: boolean
  updatedAt: Date
}

export interface QrcodeConfig {
  id: bigint
  baseUrl: string
  timeApiUrl: string
  appendTime: boolean
  qrSize: number
  errorCorrectionLevel: string
  updatedAt: Date
}

export interface RecycleBinConfig {
  id: number
  path: string
  updatedAt: Date
}

export interface AppConfig {
  id: bigint
  configKey: string
  configValue: string | null
  updatedAt: Date
}

export interface FileOpenConfig {
  id: bigint
  extension: string
  openMethod: string
  internalViewer: string | null
  updatedAt: Date
}

export interface ExcludeRule {
  id: bigint
  ruleType: string
  pattern: string
  description: string
  isRegex: boolean
  isEnabled: boolean
  priority: number
  createdAt: Date
  updatedAt: Date
}

export interface SearchHistory {
  id: bigint
  query: string
  searchType: string
  resultCount: number
  searchCount: number
  createdAt: Date
  updatedAt: Date
}

export interface DebugLog {
  id: bigint
  component: string
  message: string | null
  data: string | null
  createdAt: Date
}

export interface DevErrorLog {
  id: bigint
  url: string
  method: string
  requestParams: string | null
  requestBody: string | null
  responseStatus: number
  responseBody: string | null
  errorMessage: string | null
  createdAt: Date
}

export interface MockRoute {
  id: bigint
  path: string
  method: string
  response: string | null
  createdAt: Date
  updatedAt: Date
}

export interface ApiDoc {
  id: bigint
  name: string
  sourceFile: string
  openapiData: string
  createdAt: Date
  updatedAt: Date
}

export interface NotificationMessage {
  id: bigint
  category: string
  level: string
  title: string
  summary: string | null
  payloadJson: string | null
  isRead: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CalculatorHistory {
  id: bigint
  expression: string
  result: string
  createdAt: Date
}

export interface QrcodeHistory {
  id: bigint
  baseUrl: string
  timeApiUrl: string
  generatedUrl: string
  appendTime: boolean
  qrSize: number
  errorCorrectionLevel: string
  createdAt: Date
}

export interface Countdown {
  id: bigint
  title: string
  date: string | null
  time: string | null
  repeat: string
  createdAt: Date
  updatedAt: Date
}

export interface FileFavorite {
  id: bigint
  type: string
  name: string
  path: string | null
  query: string | null
  icon: string
  color: string
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

export interface FileAccessHistory {
  id: bigint
  fileId: bigint | null
  path: string
  name: string
  accessType: string
  accessedAt: Date
}

export interface FileContent {
  id: bigint
  fileId: bigint
  content: string | null
  preview: string | null
  indexedAt: Date
}

export interface File {
  id: bigint
  name: string
  path: string
  extension: string
  size: bigint
  createdTime: Date
  modifiedTime: Date
  accessedTime: Date
  hash: string
  isHidden: boolean
  isReadonly: boolean
  isSystem: boolean
  attributes: string
  createdAt: Date
  updatedAt: Date
}
