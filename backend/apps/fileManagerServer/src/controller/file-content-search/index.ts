import { routeConfig, responses, body, z } from 'koa-swagger-decorator'

import { OkRes } from '../common/responseType'
import { Context } from 'koa'
import { EverythingService } from '../../services/everythingService'

/**
 * 文件内容搜索域控制器
 * 涵盖：文件内容检索、内容索引统计
 *
 * 注意：内容搜索现在由 Everything 处理，不再使用单独的索引。
 */
class FileContentSearchController {
  private everythingService = EverythingService.getInstance()

  /** 内容检索（使用 Everything 搜索） */
  @routeConfig({ method: 'get', path: '/files/search-content', summary: '内容检索', tags: ['files'] })
  @responses(OkRes)
  async searchFileContent(ctx: Context) {
    const { keyword, page = '1', pageSize = '50' } = ctx.query as any
    if (!keyword) {
      ctx.status = 400
      ctx.body = { success: false, message: 'keyword is required' }
      return
    }

    const pg = {
      page: parseInt(String(page), 10) || 1,
      pageSize: parseInt(String(pageSize), 10) || 50
    }

    try {
      // 使用 Everything 搜索文件名
      const results = await this.everythingService.search({
        query: String(keyword),
        limit: pg.pageSize,
        offset: (pg.page - 1) * pg.pageSize
      })

      ctx.body = {
        success: true,
        data: {
          results: results.map(f => ({
            name: f.name,
            path: f.path,
            extension: f.extension,
            size: f.size,
            dateModified: f.dateModified,
            preview: '',
            matchCount: 0
          })),
          totalPages: Math.ceil(results.length / pg.pageSize),
          currentPage: pg.page
        }
      }
    } catch (error: any) {
      ctx.status = 500
      ctx.body = { success: false, message: error.message }
    }
  }

  /** 内容索引统计（返回 Everything 状态） */
  @routeConfig({ method: 'get', path: '/files/content-stats', summary: '内容索引统计', tags: ['files'] })
  @responses(OkRes)
  async getContentStats(ctx: Context) {
    try {
      const status = await this.everythingService.getIndexStatus()
      ctx.body = {
        success: true,
        data: {
          totalFiles: 0,
          indexedFiles: 0,
          lastIndexed: null,
          everythingStatus: status
        }
      }
    } catch (error: any) {
      ctx.status = 500
      ctx.body = { success: false, message: error.message }
    }
  }
}

export { FileContentSearchController }
