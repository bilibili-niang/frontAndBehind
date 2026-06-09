import { request } from '../client'

export interface PhotoLibrary {
  id: number
  name: string
  path: string
  isEnabled: boolean
  scanStatus: 'idle' | 'scanning' | 'completed' | 'error'
  lastScanAt: string | null
  fileCount: number
  folderCount: number
  imageCount: number
  videoCount: number
  createdAt: string
  updatedAt: string
}

export interface PhotoItem {
  id: number
  libraryId: number
  name: string
  path: string
  folderName: string
  extension: string
  size: number
  type: 'image' | 'video'
  width?: number
  height?: number
  duration?: number
  createdTime?: string
  modifiedTime?: string
  isDeleted: boolean
  createdAt: string
  updatedAt: string
}

export interface PhotoTag {
  id: number
  name: string
  type: 'author' | 'collection' | 'general'
  usageCount: number
  createdAt: string
}

export interface PhotoItemWithTags extends PhotoItem {
  tags: PhotoTag[]
}

export interface PhotoQueryOptions {
  libraryId?: number
  type?: 'image' | 'video'
  keyword?: string
  tagIds?: number[]
  folderName?: string
  page?: number
  pageSize?: number
}

export interface PagedResult<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

export interface ScanProgress {
  isScanning: boolean
  currentFile: number
  totalFiles: number
  currentPath: string
  libraryId: number
}

export interface GlobalStats {
  libraryCount: number
  totalFiles: number
  imageCount: number
  videoCount: number
  tagCount: number
}

/**
 * 写真整理 API
 */
export const photoApi = {
  /**
   * 获取所有写真库
   */
  async getLibraries(): Promise<{ success: boolean; data?: PhotoLibrary[]; error?: string }> {
    return request({ path: '/api/photos/libraries' })
  },

  /**
   * 获取单个写真库详情
   */
  async getLibraryById(id: number): Promise<{ success: boolean; data?: PhotoLibrary; error?: string }> {
    return request({ path: `/api/photos/libraries/${id}` })
  },

  /**
   * 创建写真库
   */
  async createLibrary(name: string, path: string): Promise<{ success: boolean; id?: number; error?: string }> {
    return request({
      path: '/api/photos/libraries',
      method: 'POST',
      body: { name, path }
    })
  },

  /**
   * 更新写真库
   */
  async updateLibrary(
    id: number,
    updates: { name?: string; path?: string; isEnabled?: boolean }
  ): Promise<{ success: boolean; error?: string }> {
    return request({
      path: `/api/photos/libraries/${id}`,
      method: 'PUT',
      body: updates
    })
  },

  /**
   * 删除写真库
   */
  async deleteLibrary(id: number): Promise<{ success: boolean; error?: string }> {
    return request({
      path: `/api/photos/libraries/${id}`,
      method: 'DELETE'
    })
  },

  /**
   * 触发扫描
   */
  async scanLibrary(id: number): Promise<{ success: boolean; message?: string; error?: string }> {
    return request({
      path: `/api/photos/libraries/${id}/scan`,
      method: 'POST'
    })
  },

  /**
   * 重新扫描（全量）
   */
  async rescanLibrary(id: number): Promise<{ success: boolean; message?: string; error?: string }> {
    return request({
      path: `/api/photos/libraries/${id}/rescan`,
      method: 'POST'
    })
  },

  /**
   * 获取扫描进度
   */
  async getScanProgress(id: number): Promise<{ success: boolean; data?: ScanProgress; error?: string }> {
    return request({ path: `/api/photos/libraries/${id}/scan-progress` })
  },

  /**
   * 中止扫描
   */
  async abortScan(id: number): Promise<{ success: boolean; message?: string; error?: string }> {
    return request({
      path: `/api/photos/libraries/${id}/abort-scan`,
      method: 'POST'
    })
  },

  /**
   * 分页查询写真条目
   */
  async queryItems(options: PhotoQueryOptions): Promise<{ success: boolean; data?: PagedResult<PhotoItem>; error?: string }> {
    const params: Record<string, string> = {}

    if (options.libraryId !== undefined) params.libraryId = String(options.libraryId)
    if (options.type) params.type = options.type
    if (options.keyword) params.keyword = options.keyword
    if (options.tagIds?.length) params.tagIds = JSON.stringify(options.tagIds)
    if (options.folderName) params.folderName = options.folderName
    if (options.page) params.page = String(options.page)
    if (options.pageSize) params.pageSize = String(options.pageSize)

    return request({
      path: '/api/photos/items',
      params
    })
  },

  /**
   * 获取条目详情
   */
  async getItemById(id: number): Promise<{ success: boolean; data?: PhotoItemWithTags; error?: string }> {
    return request({ path: `/api/photos/items/${id}` })
  },

  /**
   * 获取所有标签
   */
  async getTags(type?: 'author' | 'collection' | 'general'): Promise<{ success: boolean; data?: PhotoTag[]; error?: string }> {
    const params: Record<string, string> = {}
    if (type) params.type = type

    return request({ path: '/api/photos/tags', params })
  },

  /**
   * 创建标签
   */
  async createTag(name: string, type: 'author' | 'collection' | 'general' = 'general'): Promise<{ success: boolean; id?: number; error?: string }> {
    return request({
      path: '/api/photos/tags',
      method: 'POST',
      body: { name, type }
    })
  },

  /**
   * 获取写真库的文件夹列表
   */
  async getLibraryFolders(id: number): Promise<{ success: boolean; data?: string[]; error?: string }> {
    return request({ path: `/api/photos/libraries/${id}/folders` })
  },

  /**
   * 获取全局统计
   */
  async getGlobalStats(): Promise<{ success: boolean; data?: GlobalStats; error?: string }> {
    return request({ path: '/api/photos/stats' })
  }
}
