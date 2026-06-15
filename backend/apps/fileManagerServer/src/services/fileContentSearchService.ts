import { fileContentSequelizeRepo, fileSequelizeRepo } from '../repository/sequelize'
import { Op } from 'sequelize'

/**
 * file-content-search 域 Service
 * 负责文件内容索引和搜索相关业务逻辑
 * 通过 Repository 访问数据，不使用直接 SQL
 */
export interface FileContentSearchResult {
  results: Array<{
    id: number;
    name: string;
    path: string;
    extension: string;
    size: number;
    modified_time: string;
    contentPreview: string;
    matchCount: number;
  }>;
  totalPages: number;
  currentPage: number;
}

export interface ContentIndexStats {
  totalFiles: number;
  indexedFiles: number;
  lastIndexed: string | null;
}

export class FileContentSearchService {
  /**
   * 检查文件是否已有内容索引
   */
  async hasContentIndex(fileId: number): Promise<boolean> {
    return fileContentSequelizeRepo.hasContentIndex(BigInt(fileId))
  }

  /**
   * 保存文件内容索引
   */
  async saveFileContent(fileId: number, content: string, preview: string): Promise<void> {
    await fileContentSequelizeRepo.save(BigInt(fileId), content)
  }

  /**
   * 搜索文件内容（分页）
   * 通过两次查询实现：先搜内容 → 再查文件信息
   */
  async searchFileContent(
    keyword: string,
    page: number = 1,
    pageSize: number = 50
  ): Promise<FileContentSearchResult> {
    if (!keyword || keyword.trim().length === 0) {
      return { results: [], totalPages: 0, currentPage: page }
    }

    const kw = keyword.trim()
    const result = await fileContentSequelizeRepo.searchContent(kw, { page, pageSize })

    // 提取 fileId 列表，批量查询文件信息
    const fileIds = result.records
                          .map((r: any) => Number(r.fileId || r.get?.('fileId')))
                          .filter(Boolean)

    let fileMap = new Map<number, any>()
    if (fileIds.length > 0) {
      const files = await fileSequelizeRepo.findByIds(fileIds.map(BigInt))
      fileMap = new Map(files.map((f: any) => [Number(f.id), f]))
    }

    const results = result.records.map((r: any) => {
      const fc = r.toJSON ? r.toJSON() : r
      const fid = Number(fc.fileId)
      const file = fileMap.get(fid)
      const content = String(fc.content || '')
      const keywordLower = kw.toLowerCase()
      const contentLower = content.toLowerCase()
      const matchCount = contentLower.split(keywordLower).length - 1

      return {
        id: file ? Number(file.id) : fid,
        name: file ? String(file.name) : '',
        path: file ? String(file.path) : '',
        extension: file ? String(file.extension || '') : '',
        size: file ? Number(file.size || 0) : 0,
        modified_time: file ? String(file.modified_time || '') : '',
        contentPreview: String(fc.content_preview || content.substring(0, 200)),
        matchCount: Math.max(0, matchCount)
      }
    })

    return {
      results,
      totalPages: result.totalPages,
      currentPage: result.currentPage
    }
  }

  /**
   * 获取内容索引统计
   */
  async getContentIndexStats(): Promise<ContentIndexStats> {
    const stats = await fileContentSequelizeRepo.getContentIndexStats()
    return {
      totalFiles: 0, // 需要从 fileSequelizeRepo 获取，暂缓
      indexedFiles: stats.totalWithContent,
      lastIndexed: stats.lastIndexedAt ? String(stats.lastIndexedAt) : null
    }
  }
}
