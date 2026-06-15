import {
  fileFavoriteSequelizeRepo,
  fileAccessHistorySequelizeRepo,
  searchHistorySequelizeRepo
} from '../repository/sequelize'

/**
 * history 域 Service
 * 负责历史记录相关业务逻辑（搜索历史、收藏夹、访问历史）
 * 全部通过 Repository 访问数据，不使用直接 SQL
 */
export interface SearchHistoryItem {
  id: number;
  query: string;
  search_type: string;
  result_count: number;
  created_at: string;
}

export interface FileFavoriteItem {
  id: number;
  path: string;
  name: string;
  created_at: string;
}

export interface FileAccessItem {
  id: number;
  fileId: number | null;
  path: string;
  name: string;
  accessType: string;
  accessedAt: string;
}

export class HistoryService {

  // ============ 搜索历史 ============

  /**
   * 保存搜索历史
   */
  async saveSearchHistory(query: string, searchType: string, resultCount: number = 0): Promise<void> {
    await searchHistorySequelizeRepo.save({
      query,
      searchType,
      resultCount
    })
  }

  /**
   * 获取搜索历史（分页）
   */
  async getSearchHistory(limit: number = 20, type?: string): Promise<SearchHistoryItem[]> {
    const result = await searchHistorySequelizeRepo.findMany()
    const rows = result.records || []
    const filtered = type
      ? rows.filter((r: any) => String(r.search_type || r.get?.('search_type')) === type)
      : rows
    return filtered.slice(0, limit).map((r: any) => this.searchHistoryToItem(r))
  }

  /**
   * 删除搜索历史
   */
  async deleteSearchHistory(id: number): Promise<number> {
    try {
      await searchHistorySequelizeRepo.deleteOne(BigInt(id))
      return 1
    } catch {
      return 0
    }
  }

  /**
   * 清除所有搜索历史
   */
  async clearSearchHistory(): Promise<void> {
    await searchHistorySequelizeRepo.clearAll()
  }

  /**
   * 获取搜索建议（自动补全）
   */
  async getSearchSuggestions(keyword: string, limit: number = 10): Promise<string[]> {
    const kw = String(keyword || '').trim()
    if (!kw) return []
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 10))

    const rows = await searchHistorySequelizeRepo.suggest(kw, safeLimit)
    return rows.map((r: any) => String(r.query || r.get?.('query') || ''))
  }

  // ============ 收藏夹 ============

  /**
   * 获取收藏夹列表（分页）
   */
  async getFavorites(page: number = 1, pageSize: number = 20): Promise<{
    records: FileFavoriteItem[];
    total: number;
    totalPages: number;
    currentPage: number
  }> {
    const result = await fileFavoriteSequelizeRepo.findAll({ page, pageSize })
    return {
      records: (result.records || []).map((r: any) => this.favoriteToItem(r)),
      total: result.total,
      totalPages: result.totalPages,
      currentPage: result.currentPage
    }
  }

  /**
   * 添加收藏
   */
  async addFavorite(path: string, name: string, type: 'file' | 'folder' = 'file'): Promise<number> {
    const result = await fileFavoriteSequelizeRepo.create({ type, path, name })
    return Number(result.id || 0)
  }

  /**
   * 删除收藏
   */
  async deleteFavorite(id: number): Promise<boolean> {
    try {
      await fileFavoriteSequelizeRepo.deleteOne(BigInt(id))
      return true
    } catch {
      return false
    }
  }

  /**
   * 检查路径是否已收藏
   */
  async checkFavorite(path: string): Promise<boolean> {
    const result = await fileFavoriteSequelizeRepo.findAll()
    const favorites = result.records || []
    return favorites.some((item: any) => String(item.path || item.get?.('path') || '') === path)
  }

  // ============ 访问历史 ============

  /**
   * 记录文件访问
   */
  async recordAccess(fileId: number | null, path: string, name: string, accessType: 'open' | 'preview' | 'edit'): Promise<void> {
    await fileAccessHistorySequelizeRepo.create({
      fileId: fileId != null ? BigInt(fileId) : null,
      path,
      name,
      accessType
    })
  }

  /**
   * 获取最近访问记录（分页）
   */
  async getRecentAccess(page: number = 1, pageSize: number = 20): Promise<{
    records: FileAccessItem[];
    total: number;
    totalPages: number;
    currentPage: number
  }> {
    const result = await fileAccessHistorySequelizeRepo.findMany({ page, pageSize })
    return {
      records: (result.records || []).map((r: any) => this.accessToItem(r)),
      total: result.total,
      totalPages: result.totalPages,
      currentPage: result.currentPage
    }
  }

  /**
   * 清除访问历史
   */
  async clearAccessHistory(): Promise<void> {
    await fileAccessHistorySequelizeRepo.clearAll()
  }

  // ============ 私有转换方法 ============

  /**
   * 更新收藏项
   */
  async updateFavorite(id: number, data: {
    name?: string;
    path?: string | null;
    type?: 'folder' | 'file';
    icon?: string | null;
    color?: string | null;
    sortOrder?: number;
  }): Promise<FileFavoriteItem> {
    const result = await fileFavoriteSequelizeRepo.update(BigInt(id), data)
    return this.favoriteToItem(result)
  }

  /**
   * 删除单条最近访问记录
   */
  async deleteRecentAccessItem(id: number): Promise<boolean> {
    try {
      await fileAccessHistorySequelizeRepo.deleteOne(BigInt(id))
      return true
    } catch {
      return false
    }
  }

  /**
   * 获取最近访问统计
   */
  async getRecentAccessStats(): Promise<{
    total: number;
    byType: Record<string, number>;
    lastAccessedAt: string | null;
  }> {
    const stats = await fileAccessHistorySequelizeRepo.getStats()
    return {
      total: stats.total,
      byType: stats.byType,
      lastAccessedAt: stats.lastAccessedAt ? String(stats.lastAccessedAt) : null
    }
  }

  private searchHistoryToItem(r: any): SearchHistoryItem {
    const data = r.toJSON ? r.toJSON() : r
    return {
      id: Number(data.id),
      query: String(data.query || ''),
      search_type: String(data.search_type || ''),
      result_count: Number(data.result_count || 0),
      created_at: String(data.created_at || data.createdAt || '')
    }
  }

  private favoriteToItem(r: any): FileFavoriteItem {
    const data = r.toJSON ? r.toJSON() : r
    return {
      id: Number(data.id),
      path: String(data.path || ''),
      name: String(data.name || ''),
      created_at: String(data.created_at || data.createdAt || '')
    }
  }

  private accessToItem(r: any): FileAccessItem {
    const data = r.toJSON ? r.toJSON() : r
    return {
      id: Number(data.id),
      fileId: data.fileId != null ? Number(data.fileId) : null,
      path: String(data.path || ''),
      name: String(data.name || ''),
      accessType: String(data.accessType || ''),
      accessedAt: String(data.accessed_at || data.accessedAt || '')
    }
  }
}
