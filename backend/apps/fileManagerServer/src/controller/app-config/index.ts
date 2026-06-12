import { routeConfig, responses, body, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { OkRes } from '../common/responseType'
import { ConfigService } from '../../services/configService'
import { appConfigService } from '../../services/appConfigService'
import { searchHistorySequelizeRepo, appConfigSequelizeRepo } from '../../repository/sequelize'
import type { PageRequest } from '../../types/pagination'

const FILE_SEARCH_EXTRA_SETTINGS_KEY = 'file_search_extra_settings'

function parsePageRequest(query: any): PageRequest {
  return {
    current: query.current ? parseInt(String(query.current), 10) : undefined,
    size: query.size ? parseInt(String(query.size), 10) : undefined,
    descs: query.descs ? String(query.descs) : undefined,
    ascs: query.ascs ? String(query.ascs) : undefined,
    keyword: query.keyword ? String(query.keyword) : undefined,
  }
}

/**
 * 应用配置域控制器
 * 涵盖：通用配置、窗口状态、调试日志、搜索历史(配置侧)、文件搜索扩展设置、数据库维护
 * 严格遵循 Router → Controller → Service → Repository 分层
 */
class AppConfigController {
  private configService = new ConfigService()

  /** ========= 通用配置 ========= */

  @routeConfig({ method: 'get', path: '/config', summary: '获取配置', tags: ['app-config'] })
  @responses(OkRes)
  async getConfig(ctx: Context) {
    const data = await this.configService.loadConfig()
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config', summary: '保存配置', tags: ['app-config'] })
  @body(z.object({}).passthrough())
  @responses(OkRes)
  async saveConfig(ctx: Context, args: any) {
    await this.configService.saveConfig(args?.body || {})
    ctx.body = { success: true, message: 'Config saved' }
  }

  /** ========= 窗口状态 ========= */

  @routeConfig({ method: 'get', path: '/config/window-state', summary: '获取窗口状态', tags: ['app-config'] })
  @responses(OkRes)
  async getWindowState(ctx: Context) {
    const data = await appConfigService.getWindowState()
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'post', path: '/config/window-state', summary: '保存窗口状态', tags: ['app-config'] })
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

  @routeConfig({ method: 'post', path: '/config/debug-log', summary: '写入调试日志', tags: ['app-config'] })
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

  @routeConfig({ method: 'get', path: '/config/debug-logs', summary: '获取调试日志', tags: ['app-config'] })
  @responses(OkRes)
  async getDebugLogs(ctx: Context) {
    const component = String(ctx.query.component || '')
    const req = parsePageRequest(ctx.query as any)
    const data = await appConfigService.getDebugLogs(
      Object.keys(req).length > 0 ? req : undefined,
      component || undefined
    )
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'delete', path: '/config/debug-logs', summary: '清空调试日志', tags: ['app-config'] })
  @responses(OkRes)
  async clearDebugLogs(ctx: Context) {
    await appConfigService.clearDebugLogs()
    ctx.body = { success: true, message: 'Debug logs cleared' }
  }

  /** ========= 开发错误日志 ========= */

  @routeConfig({ method: 'post', path: '/dev-error-log', summary: '写入开发错误日志', tags: ['app-config'] })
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

  @routeConfig({ method: 'get', path: '/dev-error-logs', summary: '获取开发错误日志（分页查询）', tags: ['app-config'] })
  @responses(OkRes)
  async getDevErrorLogs(ctx: Context) {
    // useSearchTable 发 current/size，也兼容旧的 page/pageSize
    const query = ctx.query as any
    const req: PageRequest = {
      current: query.current ? parseInt(String(query.current), 10)
        : (query.page ? parseInt(String(query.page), 10) : undefined),
      size: query.size ? parseInt(String(query.size), 10)
        : (query.pageSize ? parseInt(String(query.pageSize), 10) : undefined),
      keyword: query.keyword ? String(query.keyword) : undefined,
    }
    const data = await appConfigService.getDevErrorLogs(req)
    ctx.body = { success: true, data }
  }

  @routeConfig({ method: 'delete', path: '/dev-error-logs', summary: '清空开发错误日志', tags: ['app-config'] })
  @responses(OkRes)
  async clearDevErrorLogs(ctx: Context) {
    await appConfigService.clearDevErrorLogs()
    ctx.body = { success: true, message: 'Dev error logs cleared' }
  }

  /** ========= 搜索历史(配置侧) ========= */

  @routeConfig({
    method: 'get',
    path: '/config/search-history/test',
    summary: '搜索历史测试接口',
    tags: ['app-config']
  })
  @responses(OkRes)
  async testSearchHistory(ctx: Context) {
    ctx.body = { success: true, message: 'Backend is reachable', timestamp: new Date().toISOString() }
  }

  @routeConfig({
    method: 'get',
    path: '/config/search-history',
    summary: '获取搜索历史（分页查询）',
    tags: ['app-config']
  })
  @responses(OkRes)
  async getConfigSearchHistory(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const result = await searchHistorySequelizeRepo.findPage(req)
    ctx.body = { success: true, data: result }
  }

  @routeConfig({ method: 'post', path: '/config/search-history', summary: '新增搜索历史', tags: ['app-config'] })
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

  @routeConfig({ method: 'delete', path: '/config/search-history', summary: '清空搜索历史', tags: ['app-config'] })
  @responses(OkRes)
  async clearConfigSearchHistory(ctx: Context) {
    await searchHistorySequelizeRepo.clearAll()
    ctx.body = { success: true, message: 'Search history cleared' }
  }

  @routeConfig({ method: 'delete', path: '/config/search-history/{id}', summary: '删除搜索历史', tags: ['app-config'] })
  @responses(OkRes)
  async deleteConfigSearchHistory(ctx: Context) {
    const id = Number((ctx.params as any)?.id)
    await searchHistorySequelizeRepo.deleteOne(BigInt(id))
    ctx.body = { success: true, message: 'Search history item deleted' }
  }

  @routeConfig({ method: 'get', path: '/config/search-suggestions', summary: '获取搜索建议', tags: ['app-config'] })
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

  @routeConfig({
    method: 'get',
    path: '/config/file-search-extra-settings',
    summary: '获取文件搜索扩展设置',
    tags: ['app-config']
  })
  @responses(OkRes)
  async getFileSearchExtraSettings(ctx: Context) {
    const data = await appConfigSequelizeRepo.getByKey(FILE_SEARCH_EXTRA_SETTINGS_KEY)
    ctx.body = { success: true, data: data ? JSON.parse(data) : null }
  }

  @routeConfig({
    method: 'post',
    path: '/config/file-search-extra-settings',
    summary: '保存文件搜索扩展设置',
    tags: ['app-config']
  })
  @body(z.object({}).passthrough())
  @responses(OkRes)
  async saveFileSearchExtraSettings(ctx: Context, args: any) {
    await appConfigSequelizeRepo.saveByKey(FILE_SEARCH_EXTRA_SETTINGS_KEY, JSON.stringify(args.body || {}))
    ctx.body = { success: true, message: 'File search extra settings saved' }
  }

  @routeConfig({
    method: 'delete',
    path: '/config/file-search-extra-settings',
    summary: '删除文件搜索扩展设置',
    tags: ['app-config']
  })
  @responses(OkRes)
  async deleteFileSearchExtraSettings(ctx: Context) {
    await appConfigSequelizeRepo.deleteByKey(FILE_SEARCH_EXTRA_SETTINGS_KEY)
    ctx.body = { success: true, message: 'File search extra settings deleted' }
  }

  /** ========= 数据库维护 ========= */

  @routeConfig({ method: 'post', path: '/config/test-db', summary: '测试数据库连接', tags: ['app-config'] })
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

  /** 获取数据库统计信息 */
  @routeConfig({
    method: 'get',
    path: '/config/database/stats',
    summary: '获取数据库统计信息',
    tags: ['app-config']
  })
  @responses(OkRes)
  async getDatabaseStats(ctx: Context) {
    const stats = await this.configService.getDatabaseStats()
    ctx.body = { success: true, stats }
  }
}

export { AppConfigController }
