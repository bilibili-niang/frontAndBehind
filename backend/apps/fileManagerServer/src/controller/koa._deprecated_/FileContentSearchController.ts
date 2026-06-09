import { routeConfig, responses, body, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { FileContentSearchService } from '../../services/fileContentSearchService'

const OkRes = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
})

/**
 * 文件内容搜索域控制器
 * 涵盖：文件内容检索、内容索引统计
 * 通过 FileContentSearchService 访问数据，不直接使用 SQL
 */
class FileContentSearchController {
  private fileContentSearchService = new FileContentSearchService()

  /** 内容检索 */
  @routeConfig({ method: 'get', path: '/files/search-content', summary: '内容检索', tags: ['files'] })
  @responses(OkRes)
  async searchFileContent(ctx: Context) {
    const { keyword, page = '1', pageSize = '50' } = ctx.query as any
    if (!keyword) {
      ctx.status = 400
      ctx.body = { success: false, message: 'keyword is required' }
      return
    }
    const pg = { page: parseInt(String(page), 10) || 1, pageSize: parseInt(String(pageSize), 10) || 50 }
    const data = await this.fileContentSearchService.searchFileContent(String(keyword), pg.page, pg.pageSize)
    ctx.body = { success: true, data }
  }

  /** 内容索引统计 */
  @routeConfig({ method: 'get', path: '/files/content-stats', summary: '内容索引统计', tags: ['files'] })
  @responses(OkRes)
  async getContentStats(ctx: Context) {
    const stats = await this.fileContentSearchService.getContentIndexStats()
    ctx.body = { success: true, data: stats }
  }
}

export { FileContentSearchController }
