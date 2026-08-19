/**
 * API 模块统一导出
 */

export { historyApi } from './history'
export { searchApi } from './search'
export { configApi } from './config'
export { fileApi } from './file'
export { fileShareApi, type ShareFile, type FileListResponse } from './fileShare'
export { mockApi } from './mock'
export { apiDebugApi } from './api-debug'
export { favoritesApi, recentApi, type FavoriteItem, type FavoriteInput, type RecentAccessItem, type RecordAccessInput } from './favorites'
export { devErrorLogApi } from './devErrorLog'
export { notificationApi, type NotificationMessage, type NotificationListResponse } from './notifications'
export { photoApi, type PhotoLibrary, type PhotoItem, type PhotoTag, type PhotoItemWithTags, type PhotoQueryOptions, type PagedResult, type ScanProgress, type GlobalStats } from './photo'
