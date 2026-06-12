import { routeConfig, responses, body, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ConfigService } from '../../services/configService'
import { AppConfigDomainService } from '../../services/appConfig'
import { appConfigService } from '../../services/appConfigService'
import { searchHistorySequelizeRepo } from '../../repository/sequelize'
import { statsRepository } from '../../repository/statsRepository'
import type { PageRequest } from '../../types/pagination'

function parsePageRequest(query: any): PageRequest {
  return {
    current: query.current ? parseInt(String(query.current), 10) : undefined,
    size: query.size ? parseInt(String(query.size), 10) : undefined,
    descs: query.descs ? String(query.descs) : undefined,
    ascs: query.ascs ? String(query.ascs) : undefined,
    keyword: query.keyword ? String(query.keyword) : undefined,
  }
}

const OkRes = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
})

const FILE_SEARCH_EXTRA_SETTINGS_KEY = 'file_search_extra_settings'

/**
 * 应用配置域控制器
 * 涵盖：通用配置、窗口状态、调试日志、搜索历史(配置侧)、文件搜索扩展设置、数据库维护
 * 严格遵循 Router → Controller → Service → Repository 分层
 */
class AppConfigController {
  private configService = new ConfigService()
  private appConfigDomainService = new AppConfigDomainService(
    new (require('../../repository/appConfigRepository').AppConfigRepository)()
  )

  /** ========= 通用配置 ========= */

  /** 获取配置 */
  @routeConfig({ method: 'get', path: '/config', summary: '获取配置', tags: ['config'] })
  @responses(OkRes)
  async getConfig(ctx: Context) {
    const data = await this.configService.loadConfig()
    ctx.body = { success: true, data }
  }

  /** 保存配置 */
  @routeConfig({ method: 'post', path: '/config', summary: '保存配置', tags: ['config'] })
  @body(z.object({}).passthrough())
  @responses(OkRes)
  async saveConfig(ctx: Context, args: any) {
    await this.configService.saveConfig(args?.body || {})
    ctx.body = { success: true, message: 'Config saved' }
  }

  /** ========= 窗口状态 ========= */

  /** 获取窗口状态 */
  @routeConfig({ method: 'get', path: '/config/window-state', summary: '获取窗口状态', tags: ['config'] })
  @responses(OkRes)
  async getWindowState(ctx: Context) {
    const data = await appConfigService.getWindowState()
    ctx.body = { success: true, data }
  }

  /** 保存窗口状态 */
  @routeConfig({ method: 'post', path: '/config/window-state', summary: '保存窗口状态', tags: ['config'] })
  @body(z.object({
    width: z.number().optional(),
    height: z.number().optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    is_maximized: z.boolean().optional(),
    is_fullscreen: z.boolean().optional()
  }))
  @responses(OkRes)
  async saveWindowState(ctx: Context, args: any) {
    await appConfigService.saveWindowState(args.body || {})
    ctx.body = { success: true, message: 'Window state saved' }
  }

  /** ========= 调试日志 ========= */

  /** 写入调试日志 */
  @routeConfig({ method: 'post', path: '/config/debug-log', summary: '写入调试日志', tags: ['config'] })
  @body(z.object({ component: z.string(), message: z.string(), data: z.any().optional() }))
  @responses(OkRes)
  async addDebugLog(ctx: Context, args: any) {
    const { component, message, data } = args.body || {}
    if (!component || !message) {
      ctx.status = 400
      ctx.body = { success: false, error: 'component and message are required' }
      return
    }
    await appConfigService.addDebugLog(component, message, data)
    ctx.body = { success: true, message: 'Debug log added' }
  }

  /** 获取调试日志 */
  @routeConfig({ method: 'get', path: '/config/debug-logs', summary: '获取调试日志', tags: ['config'] })
  @responses(OkRes)
  async getDebugLogs(ctx: Context) {
    const query = ctx.query as any
    const component = String(query.component || '') || undefined
    // 兼容旧客户端 limit 参数，映射为 size
    const req: PageRequest = {
      size: query.limit ? parseInt(String(query.limit), 10) : undefined,
      keyword: query.keyword ? String(query.keyword) : undefined,
    }
    const result = await appConfigService.getDebugLogs(req, component)
    ctx.body = { success: true, data: result }
  }

  /** 清空调试日志 */
  @routeConfig({ method: 'delete', path: '/config/debug-logs', summary: '清空调试日志', tags: ['config'] })
  @responses(OkRes)
  async clearDebugLogs(ctx: Context) {
    await appConfigService.clearDebugLogs()
    ctx.body = { success: true, message: 'Debug logs cleared' }
  }

  /** ========= 开发错误日志 ========= */

  /** 写入开发错误日志 */
  @routeConfig({ method: 'post', path: '/config/dev-error-log', summary: '写入开发错误日志', tags: ['config'] })
  @body(z.object({
    url: z.string(),
    method: z.string(),
    request_params: z.string().optional(),
    request_body: z.string().optional(),
    response_status: z.number(),
    response_body: z.string().optional(),
    error_message: z.string().optional()
  }))
  @responses(OkRes)
  async addDevErrorLog(ctx: Context, args: any) {
    await appConfigService.addDevErrorLog(args.body || {})
    ctx.body = { success: true, message: 'Dev error log added' }
  }

  /** 获取开发错误日志 */
  @routeConfig({ method: 'get', path: '/config/dev-error-logs', summary: '获取开发错误日志', tags: ['config'] })
  @responses(OkRes)
  async getDevErrorLogs(ctx: Context) {
    // 兼容旧客户端 page/pageSize 参数
    const query = ctx.query as any
    const req: PageRequest = {
      current: query.current ? parseInt(String(query.current), 10)
        : (query.page ? parseInt(String(query.page), 10) : undefined),
      size: query.size ? parseInt(String(query.size), 10)
        : (query.pageSize ? parseInt(String(query.pageSize), 10) : undefined),
      keyword: query.keyword ? String(query.keyword) : undefined,
    }
    const result = await appConfigService.getDevErrorLogs(req)
    ctx.body = { success: true, data: result }
  }

  /** 清空开发错误日志 */
  @routeConfig({ method: 'delete', path: '/config/dev-error-logs', summary: '清空开发错误日志', tags: ['config'] })
  @responses(OkRes)
  async clearDevErrorLogs(ctx: Context) {
    await appConfigService.clearDevErrorLogs()
    ctx.body = { success: true, message: 'Dev error logs cleared' }
  }

  /** ========= 搜索历史(配置侧) ========= */

  /** 搜索历史测试接口 */
  @routeConfig({ method: 'get', path: '/config/search-history/test', summary: '搜索历史测试接口', tags: ['config'] })
  @responses(OkRes)
  async testSearchHistory(ctx: Context) {
    ctx.body = { success: true, message: 'Backend is reachable', timestamp: new Date().toISOString() }
  }

  /** 获取搜索历史(配置侧) */
  @routeConfig({ method: 'get', path: '/config/search-history', summary: '获取搜索历史', tags: ['config'] })
  @responses(OkRes)
  async getConfigSearchHistory(ctx: Context) {
    const limit = parseInt(String(ctx.query.limit || '20'), 10) || 20
    const result = await searchHistorySequelizeRepo.findMany({ pageSize: limit })
    ctx.body = { success: true, data: { history: result.records } }
  }

  /** 新增搜索历史(配置侧) */
  @routeConfig({ method: 'post', path: '/config/search-history', summary: '新增搜索历史', tags: ['config'] })
  @body(z.object({ query: z.string(), search_type: z.string().optional(), result_count: z.number().optional() }))
  @responses(OkRes)
  async addConfigSearchHistory(ctx: Context, args: any) {
    const { query, search_type, result_count } = args.body || {}
    if (!query) {
      ctx.status = 400
      ctx.body = { success: false, error: 'query is required' }
      return
    }
    await searchHistorySequelizeRepo.save({
      query,
      searchType: search_type || 'filename',
      resultCount: result_count || 0
    })
    ctx.body = { success: true, message: 'Search history added' }
  }

  /** 清空搜索历史(配置侧) */
  @routeConfig({ method: 'delete', path: '/config/search-history', summary: '清空搜索历史', tags: ['config'] })
  @responses(OkRes)
  async clearConfigSearchHistory(ctx: Context) {
    await searchHistorySequelizeRepo.clearAll()
    ctx.body = { success: true, message: 'Search history cleared' }
  }

  /** 删除搜索历史(配置侧) */
  @routeConfig({ method: 'delete', path: '/config/search-history/{id}', summary: '删除搜索历史', tags: ['config'] })
  @responses(OkRes)
  async deleteConfigSearchHistory(ctx: Context) {
    const id = Number((ctx.params as any)?.id)
    await searchHistorySequelizeRepo.deleteOne(BigInt(id))
    ctx.body = { success: true, message: 'Search history item deleted' }
  }

  /** 获取搜索建议 */
  @routeConfig({ method: 'get', path: '/config/search-suggestions', summary: '获取搜索建议', tags: ['config'] })
  @responses(OkRes)
  async getSearchSuggestions(ctx: Context) {
    const query = String(ctx.query.query || '')
    const limit = parseInt(String(ctx.query.limit || '10'), 10) || 10
    if (!query) {
      ctx.body = { success: true, data: { suggestions: [] } }
      return
    }
    const suggestions = await searchHistorySequelizeRepo.suggest(query, limit)
    ctx.body = { success: true, data: { suggestions } }
  }

  /** ========= 文件搜索扩展设置 ========= */

  /** 获取文件搜索扩展设置 */
  @routeConfig({
    method: 'get',
    path: '/config/file-search-extra-settings',
    summary: '获取文件搜索扩展设置',
    tags: ['config']
  })
  @responses(OkRes)
  async getFileSearchExtraSettings(ctx: Context) {
    const data = await this.appConfigDomainService.getFileSearchExtraSettings(FILE_SEARCH_EXTRA_SETTINGS_KEY)
    ctx.body = { success: true, data }
  }

  /** 保存文件搜索扩展设置 */
  @routeConfig({
    method: 'post',
    path: '/config/file-search-extra-settings',
    summary: '保存文件搜索扩展设置',
    tags: ['config']
  })
  @body(z.object({}).passthrough())
  @responses(OkRes)
  async saveFileSearchExtraSettings(ctx: Context, args: any) {
    await this.appConfigDomainService.saveFileSearchExtraSettings(FILE_SEARCH_EXTRA_SETTINGS_KEY, args.body || {})
    ctx.body = { success: true, message: 'File search extra settings saved' }
  }

  /** 删除文件搜索扩展设置 */
  @routeConfig({
    method: 'delete',
    path: '/config/file-search-extra-settings',
    summary: '删除文件搜索扩展设置',
    tags: ['config']
  })
  @responses(OkRes)
  async deleteFileSearchExtraSettings(ctx: Context) {
    await this.appConfigDomainService.deleteFileSearchExtraSettings(FILE_SEARCH_EXTRA_SETTINGS_KEY)
    ctx.body = { success: true, message: 'File search extra settings deleted' }
  }

  /** ========= 数据库维护 ========= */

  /** 测试数据库连接 */
  @routeConfig({ method: 'post', path: '/config/test-db', summary: '测试数据库连接', tags: ['config'] })
  @body(z.object({
    host: z.string(),
    port: z.number().optional(),
    username: z.string(),
    password: z.string(),
    database: z.string()
  }))
  @responses(OkRes)
  async testDatabaseConnection(ctx: Context, args: any) {
    const result = await this.configService.testDatabaseConnection(args.body || {})
    ctx.body = { success: result }
  }

  /** 获取数据库统计 */
  @routeConfig({ method: 'get', path: '/config/database/stats', summary: '获取数据库统计', tags: ['config'] })
  @responses(OkRes)
  async getDatabaseStats(ctx: Context) {
    const stats = await statsRepository.getDatabaseStats()
    ctx.body = { success: true, data: { stats } }
  }

  /** 执行数据库维护 */
  @routeConfig({ method: 'post', path: '/config/database/maintain', summary: '执行数据库维护', tags: ['config'] })
  @body(z.object({}).passthrough())
  @responses(OkRes)
  async maintainDatabase(ctx: Context, args: any) {
    const result = await statsRepository.maintainDatabase(args.body || {})
    ctx.body = { success: true, data: { result }, message: 'Database maintenance completed' }
  }
}

export { AppConfigController }
