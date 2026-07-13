import { request } from '../client'
import type {
  SearchResult,
  SearchOptions,
  FileCountByCategory,
  IndexStatus
} from '../types'

/**
 * 搜索 API
 *
 * 使用 Everything 实时索引，不再需要手动扫描。
 */
export const searchApi = {
  /**
   * 搜索文件
   * @param query - 搜索关键词（支持 Everything 语法）
   * @param page - 页码
   * @param pageSize - 每页数量
   * @param options - 搜索选项
   */
  async searchFiles(
    query: string,
    page: number,
    pageSize: number,
    options?: SearchOptions
  ): Promise<SearchResult> {
    return request(
      {
        path: '/api/files/search',
        method: 'GET',
        params: { query, page: String(page), pageSize: String(pageSize), ...options }
      },
      { channel: 'searchFiles', args: [query, page, pageSize, options] }
    )
  },

  /**
   * 按分类获取文件
   * @param category - 分类
   * @param page - 页码
   * @param pageSize - 每页数量
   * @param directoryPaths - 限定目录路径
   */
  async getFilesByCategory(
    category: string,
    page: number,
    pageSize: number,
    directoryPaths?: string[]
  ): Promise<SearchResult> {
    const directoryParam = directoryPaths && directoryPaths.length > 0
      ? directoryPaths.join('||')
      : undefined

    return request(
      {
        path: '/api/files/category',
        params: { category, page, pageSize, directoryPaths: directoryParam }
      },
      { channel: 'getFilesByCategory', args: [category, page, pageSize, directoryPaths] }
    )
  },

  /**
   * 获取目录建议
   * @param keyword - 关键词
   * @param limit - 返回数量限制
   */
  async getDirectorySuggestions(keyword: string = '', limit: number = 100): Promise<{ success: boolean; directories: string[] }> {
    return request(
      {
        path: '/api/files/directories',
        params: { keyword, limit }
      },
      { channel: 'getDirectorySuggestions', args: [keyword, limit] }
    )
  },

  /**
   * 获取 Everything 索引状态
   */
  async getIndexStatus(): Promise<IndexStatus> {
    return request(
      { path: '/api/files/index/status' },
      { channel: 'getIndexStatus' }
    )
  },

  /**
   * 获取文件分类统计
   */
  async getFileCounts(): Promise<FileCountByCategory> {
    return request(
      { path: '/api/files/counts' },
      { channel: 'getFileCounts' }
    )
  },

  /**
   * 获取搜索历史
   * @param limit - 返回数量限制
   */
  async getSearchHistory(limit: number = 10): Promise<{ success: boolean; history: any[] }> {
    return request(
      { path: '/api/files/search/history', params: { limit: String(limit) } },
      { channel: 'getSearchHistory', args: [limit] }
    )
  },

  /**
   * 保存搜索历史
   * @param query - 搜索关键词
   * @param searchType - 搜索类型
   */
  async saveSearchHistory(query: string, searchType: string): Promise<{ success: boolean }> {
    return request(
      { path: '/api/files/search/history', method: 'POST', body: { query, searchType } },
      { channel: 'saveSearchHistory', args: [query, searchType] }
    )
  },

  /**
   * 删除搜索历史
   * @param id - 历史记录ID
   */
  async removeSearchHistory(id: number): Promise<{ success: boolean }> {
    return request(
      { path: `/api/files/search/history/${id}`, method: 'DELETE' },
      { channel: 'removeSearchHistory', args: [id] }
    )
  },

  /**
   * 计算文件 MD5 哈希
   * @param filePath - 文件路径
   */
  async calculateHash(filePath: string): Promise<{ success: boolean; data: { hash: string } }> {
    return request(
      {
        path: '/api/files/hash',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'calculateHash', args: [filePath] }
    )
  },

  /**
   * 搜索文件（别名，兼容旧代码）
   */
  async search(params: any): Promise<any> {
    const { query, page, pageSize, fileType, extensions, minSize, maxSize, directoryPaths } = params
    return this.searchFiles(
      query,
      page,
      pageSize,
      {
        fileType,
        extensions,
        minSize,
        maxSize,
        ...(directoryPaths && directoryPaths.length > 0 ? { directoryPaths: directoryPaths.join('||') } : {})
      }
    )
  },

  /**
   * 打开文件（读取内容）
   * @param filePath - 文件路径
   */
  async openFile(filePath: string): Promise<{ success: boolean; content?: string; message?: string }> {
    return request(
      {
        path: '/api/files/open',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'openFile', args: [filePath] }
    )
  },

  /**
   * 用系统默认程序打开文件
   * @param filePath - 文件路径
   */
  async openInSystem(filePath: string): Promise<{ success: boolean; message?: string }> {
    return request(
      {
        path: '/api/files/open-system',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'openInSystem', args: [filePath] }
    )
  },

  /**
   * 删除文件
   * @param filePath - 文件路径
   */
  async deleteFile(filePath: string): Promise<{ success: boolean; message?: string }> {
    return request(
      {
        path: '/api/files/delete',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'deleteFile', args: [filePath] }
    )
  },
}
