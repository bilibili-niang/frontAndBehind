import {
  routeConfig,
  responses,
  body,
  z
} from 'koa-swagger-decorator'
import {Context} from 'koa'
import {
  normalizePaginationQuery
} from '@behind/common'
import {
  DatabaseService
} from '../../services/databaseService'
import {
  FileService
} from '../../services/fileService'
import {
  FavoriteRepository
} from '../../repository/favoriteRepository'
import {
  NotificationService
} from '../../services/notificationService'

const OkRes = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
})

class CompatibilityKoaController {
  private db = new DatabaseService()
  private fileService = FileService.getInstance()
  private favoriteRepo = new FavoriteRepository(this.db)
  private notificationService = new NotificationService()
  
  @routeConfig({
    method: 'get',
    path: '/files/category',
    summary: '按分类获取文件(兼容query参数)',
    tags: ['files']
  })
  @responses(OkRes)
  async getFilesByCategoryAlias(ctx: Context) {
    const category = String((ctx.query as any)?.category || '')
    if (!category) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'category is required'
      }
      return
    }
    const {
      page = '1',
      pageSize = '50',
      directoryPaths,
      directoryKeyword
    } = ctx.query as any
    const pg = normalizePaginationQuery(page, pageSize, 50)
    const dirs = directoryPaths ? String(directoryPaths).split('||').map((item) => item.trim())
      .filter(Boolean) : undefined
    const data = await this.fileService.getFilesByCategory(category, pg.page, pg.pageSize, dirs, directoryKeyword ? String(directoryKeyword) : undefined)
    ctx.body = {success: true, data}
  }
  
  @routeConfig({
    method: 'post',
    path: '/files/clear-index',
    summary: '清空索引数据(兼容别名)',
    tags: ['files']
  })
  @responses(OkRes)
  async clearIndexAlias(ctx: Context) {
    await this.fileService.clearAllData()
    ctx.body = {
      success: true,
      message: 'All data cleared'
    }
  }
  
  @routeConfig({
    method: 'get',
    path: '/favorites/check',
    summary: '检查路径是否已收藏',
    tags: ['favorites']
  })
  @responses(OkRes)
  async checkFavorite(ctx: Context) {
    const targetPath = String((ctx.query as any)?.path || '')
    const favorites = await this.favoriteRepo.findAll()
    const isFavorited = favorites.some((item) => String(item.path || '') === targetPath)
    ctx.body = {
      success: true,
      data: {isFavorited}
    }
  }
  
  @routeConfig({
    method: 'put',
    path: '/mock/routes',
    summary: '更新Mock路由(按oldMethod/oldPath)',
    tags: ['mock']
  })
  @body(z.object({
    oldMethod: z.string(),
    oldPath: z.string(),
    method: z.string(),
    path: z.string(),
    response: z.any().optional()
  }))
  @responses(OkRes)
  async updateMockRouteByKey(ctx: Context, args: any) {
    const payload = args.body || {}
    await this.db.updateMockRoute(payload.oldMethod, payload.oldPath, payload.method, payload.path, payload.response)
    ctx.body = {
      success: true,
      message: 'Route updated successfully'
    }
  }
  
  @routeConfig({
    method: 'delete',
    path: '/mock/routes',
    summary: '删除Mock路由(按method/path)',
    tags: ['mock']
  })
  @body(z.object({
    method: z.string(),
    path: z.string()
  }))
  @responses(OkRes)
  async deleteMockRouteByKey(ctx: Context, args: any) {
    const payload = args.body || {}
    await this.db.deleteMockRoute(payload.method, payload.path)
    ctx.body = {
      success: true,
      message: 'Route deleted successfully'
    }
  }
  
  // ==================== Notifications 域 - MySQL 真实化 ====================
  
  @routeConfig({
    method: 'get',
    path: '/notifications',
    summary: '查询通知列表(MySQL真实化)',
    tags: ['notifications']
  })
  @responses(OkRes)
  async getNotifications(ctx: Context) {
    const page = Math.max(1, parseInt(String((ctx.query as any).page || '1'), 10) || 1)
    const pageSize = Math.max(1, Math.min(100, parseInt(String((ctx.query as any).pageSize || '20'), 10) || 20))
    const isReadParam = (ctx.query as any).isRead
    const category = String((ctx.query as any).category || '').trim() || undefined
    const isRead = isReadParam !== undefined ? String(isReadParam) === 'true' || String(isReadParam) === '1' : undefined
    
    const result = await this.notificationService.getNotifications({
      page,
      pageSize,
      isRead,
      category
    })
    
    ctx.body = {success: true, ...result}
  }
  
  @routeConfig({
    method: 'get',
    path: '/notifications/unread-count',
    summary: '获取未读通知数量(MySQL真实化)',
    tags: ['notifications']
  })
  @responses(OkRes)
  async getNotificationUnreadCount(ctx: Context) {
    const unreadCount = await this.notificationService.getUnreadCount()
    ctx.body = {success: true, unreadCount}
  }
  
  @routeConfig({
    method: 'patch',
    path: '/notifications/{id}/read',
    summary: '标记单条通知已读(MySQL真实化)',
    tags: ['notifications']
  })
  @responses(OkRes)
  async markNotificationRead(ctx: Context) {
    const id = parseInt(String((ctx.params as any)?.id), 10)
    if (!id) {
      ctx.status = 400
      ctx.body = {
        success: false,
        message: 'id is required'
      }
      return
    }
    await this.notificationService.markAsRead(id)
    ctx.body = {success: true}
  }
  
  @routeConfig({
    method: 'patch',
    path: '/notifications/read-all',
    summary: '标记全部通知已读(MySQL真实化)',
    tags: ['notifications']
  })
  @responses(OkRes)
  async markAllNotificationsRead(ctx: Context) {
    await this.notificationService.markAllAsRead()
    ctx.body = {success: true}
  }
  
  @routeConfig({
    method: 'delete',
    path: '/notifications/read',
    summary: '清空已读通知(MySQL真实化)',
    tags: ['notifications']
  })
  @responses(OkRes)
  async clearReadNotifications(ctx: Context) {
    await this.notificationService.clearRead()
    ctx.body = {success: true}
  }
}

export {CompatibilityKoaController}
