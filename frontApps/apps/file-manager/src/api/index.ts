/**
 * API 统一入口
 * 所有 API 相关模块和类型通过此处导出
 */

// 客户端
export { request, type RequestConfig, type ElectronConfig } from './client'

// 类型
export * from './types'

// API 模块
export {
  historyApi,
  searchApi,
  configApi,
  fileApi,
  fileShareApi,
  mockApi,
  apiDebugApi,
  devErrorLogApi,
  favoritesApi,
  recentApi,
  notificationApi,
  photoApi,
  type ShareFile,
  type FileListResponse,
  type FavoriteItem,
  type FavoriteInput,
  type RecentAccessItem,
  type RecordAccessInput,
  type NotificationMessage,
  type NotificationListResponse,
  type PhotoLibrary,
  type PhotoItem,
  type PhotoTag,
  type PhotoItemWithTags,
  type PhotoQueryOptions,
  type PagedResult,
  type ScanProgress,
  type GlobalStats
} from './modules'
