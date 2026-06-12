import { routeConfig, responses, body, z } from 'koa-swagger-decorator'

import { OkRes } from '../common/responseType'
import { Context } from 'koa'
import {
  fileFavoriteSequelizeRepo,
  fileAccessHistorySequelizeRepo,
  searchHistorySequelizeRepo
} from '../../repository/sequelize'
import { HistoryService } from '../../services/historyService'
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

/**
 * 历史记录域控制器
 * 涵盖：收藏夹、最近访问、搜索历史
 */
class HistoryController {
  private historyService = new HistoryService()
  private fileFavoriteRepo = fileFavoriteSequelizeRepo
  private fileAccessHistoryRepo = fileAccessHistorySequelizeRepo
  private searchHistoryRepo = searchHistorySequelizeRepo

  /** ========== Favorites 收藏 ========== */

  /** 获取收藏列表（分页查询） */
  @routeConfig({ method: 'get', path: '/favorites', summary: '获取收藏列表（分页查询）', tags: ['favorites'] })
  @responses(OkRes)
  async getFavorites(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const result = await this.fileFavoriteRepo.findPage(req)
    ctx.body = { success: true, data: result }
  }

  /** 新增收藏项 */
  @routeConfig({ method: 'post', path: '/favorites', summary: '新增收藏项', tags: ['favorites'] })
  @body(z.object({
    type: z.enum(['folder', 'search', 'file']),
    name: z.string(),
    path: z.string().optional(),
    query: z.string().optional()
  }))
  @responses(OkRes)
  async addFavorite(ctx: Context, args: any) {
    const favorite = await this.fileFavoriteRepo.create(args.body || {})
    ctx.status = 201
    ctx.body = { success: true, data: { id: favorite.id }, message: 'Favorite added successfully' }
  }

  /** 更新收藏项 */
  @routeConfig({ method: 'put', path: '/favorites/{id}', summary: '更新收藏项', tags: ['favorites'] })
  @body(z.object({
    name: z.string().optional(),
    path: z.string().optional(),
    type: z.string().optional()
  }))
  @responses(OkRes)
  async updateFavorite(ctx: Context, args: any) {
    const id = BigInt(parseInt(String((ctx.params as any)?.id), 10))
    try {
      await this.fileFavoriteRepo.update(id, args.body || {})
      ctx.body = { success: true, message: 'Favorite updated successfully' }
    } catch (error) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Favorite not found' }
    }
  }

  /** 删除收藏项 */
  @routeConfig({ method: 'delete', path: '/favorites/{id}', summary: '删除收藏项', tags: ['favorites'] })
  @responses(OkRes)
  async deleteFavorite(ctx: Context) {
    const id = BigInt(parseInt(String((ctx.params as any)?.id), 10))
    try {
      await this.fileFavoriteRepo.deleteOne(id)
      ctx.body = { success: true, message: 'Favorite deleted successfully' }
    } catch (error) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Favorite not found' }
    }
  }

  /** 检查路径是否已收藏 (兼容接口) */
  @routeConfig({ method: 'get', path: '/favorites/check', summary: '检查路径是否已收藏', tags: ['favorites'] })
  @responses(OkRes)
  async checkFavorite(ctx: Context) {
    const targetPath = String((ctx.query as any)?.path || '')
    const result = await this.fileFavoriteRepo.findAll()
    const isFavorited = (result.records || []).some((item: any) => String(item.path || '') === targetPath)
    ctx.body = { success: true, data: { isFavorited } }
  }

  /** ========== Recent 最近访问 ========== */

  /** 获取最近访问记录（分页查询） */
  @routeConfig({ method: 'get', path: '/recent', summary: '获取最近访问记录（分页查询）', tags: ['recent'] })
  @responses(OkRes)
  async getRecentAccess(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const result = await this.fileAccessHistoryRepo.findPage(req)
    ctx.body = { success: true, data: result }
  }

  /** 记录最近访问 */
  @routeConfig({ method: 'post', path: '/recent', summary: '记录最近访问', tags: ['recent'] })
  @body(z.object({ path: z.string(), name: z.string().optional(), type: z.string().optional() }))
  @responses(OkRes)
  async addRecentAccess(ctx: Context, args: any) {
    const record = await this.fileAccessHistoryRepo.create(args.body || {})
    ctx.status = 201
    ctx.body = { success: true, data: { id: record.id }, message: 'Recent access recorded' }
  }

  /** 清空最近访问记录 */
  @routeConfig({ method: 'delete', path: '/recent', summary: '清空最近访问记录', tags: ['recent'] })
  @responses(OkRes)
  async clearRecentAccess(ctx: Context) {
    await this.fileAccessHistoryRepo.clearAll()
    ctx.body = { success: true, message: 'Recent access cleared' }
  }

  /** 删除单条最近访问记录 */
  @routeConfig({ method: 'delete', path: '/recent/{id}', summary: '删除单条最近访问记录', tags: ['recent'] })
  @responses(OkRes)
  async deleteRecentAccessItem(ctx: Context) {
    const id = BigInt(parseInt(String((ctx.params as any)?.id), 10))
    try {
      await this.fileAccessHistoryRepo.deleteOne(id)
      ctx.body = { success: true, message: 'Recent access deleted' }
    } catch (error) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Recent access not found' }
    }
  }

  /** 获取最近访问统计 */
  @routeConfig({ method: 'get', path: '/recent/stats', summary: '获取最近访问统计', tags: ['recent'] })
  @responses(OkRes)
  async getRecentAccessStats(ctx: Context) {
    const stats = await this.fileAccessHistoryRepo.getStats()
    ctx.body = { success: true, data: { stats } }
  }

  /** ========== Search History 搜索历史 ========== */

  /** 获取搜索历史（分页查询） */
  @routeConfig({ method: 'get', path: '/files/search/history', summary: '获取搜索历史（分页查询）', tags: ['files'] })
  @responses(OkRes)
  async getSearchHistory(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const result = await this.searchHistoryRepo.findPage(req)
    ctx.body = { success: true, data: result }
  }

  /** 新增搜索历史 */
  @routeConfig({ method: 'post', path: '/files/search/history', summary: '新增搜索历史', tags: ['files'] })
  @body(z.object({ query: z.string(), searchType: z.string().optional() }))
  @responses(OkRes)
  async saveSearchHistory(ctx: Context, args: any) {
    const { query, searchType } = args.body || {}
    if (!query) {
      ctx.status = 400
      ctx.body = { success: false, message: 'query is required' }
      return
    }
    await this.searchHistoryRepo.save({ query, searchType: searchType || 'filename' })
    ctx.body = { success: true }
  }

  /** 删除搜索历史 */
  @routeConfig({ method: 'delete', path: '/files/search/history/{id}', summary: '删除搜索历史', tags: ['files'] })
  @responses(OkRes)
  async deleteSearchHistory(ctx: Context) {
    const id = BigInt(parseInt(String((ctx.params as any)?.id), 10))
    await this.searchHistoryRepo.deleteOne(id)
    ctx.body = { success: true }
  }
}

export { HistoryController }
