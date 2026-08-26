/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 核心 Service：创建 / 列表 / 详情 / 编辑 / 删除 + 计数维护 + 阈值自动下架
 */

import { Op } from 'sequelize'
import { createHash } from 'crypto'
import ShareRepository from '@/repository/ShareRepository'
import ShareCategoryRepository from '@/repository/ShareCategoryRepository'
import {
  detectPlatform,
  SHARE_STATUS,
  type SharePlatform
} from '@/config/shareEnums'
import { BusinessError } from '@behind/utils'
import seq from '@/config/db'
import { info as logInfo, error as logError } from '@/config/log4j'

export interface CreateShareInput {
  title: string
  url: string
  categoryId: string
  description?: string
  coverImage?: string
  extractCode?: string
  scrapedData?: any
  sourceType?: 'manual' | 'crawl'
  taskId?: string
  searchQuery?: string
}

/** 来源类型枚举 */
export type SourceType = 'manual' | 'crawl' | 'all'

export default class ShareService {
  private shareRepo: ShareRepository
  private categoryRepo: ShareCategoryRepository

  constructor() {
    this.shareRepo = new ShareRepository()
    this.categoryRepo = new ShareCategoryRepository()
  }

  /** 创建分享（自动识别平台 + 分类校验 + URL 去重） */
  async create(userId: string, data: CreateShareInput) {
    if (!data.title?.trim()) throw new BusinessError('标题不能为空', 400)
    if (!data.url?.trim()) throw new BusinessError('链接不能为空', 400)
    if (!data.categoryId) throw new BusinessError('分类必填', 400)

    const category = await this.categoryRepo.findById(data.categoryId)
    if (!category) throw new BusinessError('分类不存在', 400)

    const platform: SharePlatform = detectPlatform(data.url)
    const urlHash = createHash('sha256').update(data.url.trim()).digest('hex')

    // 应用层查重：同 urlHash 在未软删状态下唯一（DB 层不加 UNIQUE，paranoid + 软删记录可重复）
    const ShareModel = seq.models.Share as any
    const existing = await ShareModel.findOne({ where: { urlHash, deletedAt: null } })
    if (existing) throw new BusinessError('该分享链接已存在，请勿重复发布', 409)

    return seq.transaction(async () => {
      return this.shareRepo.create({
        userId,
        title: data.title.trim(),
        url: data.url.trim(),
        urlHash,
        platform,
        categoryId: data.categoryId,
        description: data.description || null,
        coverImage: data.coverImage || null,
        extractCode: data.extractCode || null,
        scrapedData: data.scrapedData || null,
        status: SHARE_STATUS.ONLINE
      } as any)
    })
  }

  /** 列表（分页 + 筛选 + 搜索） */
  async list(query: {
    current?: number
    size?: number
    keyword?: string
    categoryId?: string
    platform?: string
    status?: number
    sourceType?: SourceType
  }) {
    const where: any = {
      status: query.status ?? SHARE_STATUS.ONLINE
    }
    if (query.categoryId) where.categoryId = query.categoryId
    if (query.platform) where.platform = query.platform

    // sourceType 筛选：manual / crawl / all（不传或 all 时不筛选）
    if (query.sourceType && query.sourceType !== 'all') {
      where.sourceType = query.sourceType
      logInfo(`[ShareService.list] 按 sourceType=${query.sourceType} 筛选`)
    }

    if (query.keyword?.trim()) {
      where[Op.or] = [
        { title: { [Op.like]: `%${query.keyword.trim()}%` } },
        { description: { [Op.like]: `%${query.keyword.trim()}%` } }
      ]
    }

    logInfo(`[ShareService.list] 查询条件: ${JSON.stringify(where)}`)

    return this.shareRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order: [['createdAt', 'DESC']] }
    )
  }

  /** 详情（viewCount +1 原子操作） */
  async detail(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).status === SHARE_STATUS.DELETED) {
      throw new BusinessError('分享已被删除', 404)
    }

    // 原子 +1（避免并发覆盖）
    await seq.transaction(async () => {
      const current = (share as any).viewCount || 0
      await this.shareRepo.update(id, { viewCount: current + 1 } as any)
    })

    return share
  }

  /** 编辑分享（仅本人） */
  async update(id: string, userId: string, data: Partial<CreateShareInput>) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).userId !== userId) throw new BusinessError('无权操作', 403)

    const updateData: any = { ...data }
    if (data.url) updateData.platform = detectPlatform(data.url)

    return this.shareRepo.update(id, updateData as any)
  }

  /** 下架分享（仅本人，status=1） */
  async remove(id: string, userId: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).userId !== userId) throw new BusinessError('无权操作', 403)

    return this.shareRepo.update(id, { status: SHARE_STATUS.OFFLINE } as any)
  }

  /** 重新上架（仅本人，status=0） */
  async restore(id: string, userId: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).userId !== userId) throw new BusinessError('无权操作', 403)
    return this.shareRepo.update(id, { status: SHARE_STATUS.ONLINE } as any)
  }

  /** 我的发布（DataScope.SELF） */
  async myPublish(userId: string, query: any) {
    return this.shareRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where: { userId }, order: [['createdAt', 'DESC']] }
    )
  }

  /** 举报阈值自动下架（被 ReportService.create 调用） */
  async reportAutoOffline(id: string) {
    return this.shareRepo.update(id, { status: SHARE_STATUS.OFFLINE } as any)
  }

  // ========== 计数维护（被互动 Service 调用） ==========

  async incLikeCount(id: string, delta: number) {
    const share = await this.shareRepo.findById(id)
    if (!share) return
    const current = (share as any).likeCount || 0
    await this.shareRepo.update(id, { likeCount: Math.max(0, current + delta) } as any)
  }

  async incFavoriteCount(id: string, delta: number) {
    const share = await this.shareRepo.findById(id)
    if (!share) return
    const current = (share as any).favoriteCount || 0
    await this.shareRepo.update(id, { favoriteCount: Math.max(0, current + delta) } as any)
  }

  async incCommentCount(id: string, delta: number) {
    const share = await this.shareRepo.findById(id)
    if (!share) return
    const current = (share as any).commentCount || 0
    await this.shareRepo.update(id, { commentCount: Math.max(0, current + delta) } as any)
  }

  async incReportCount(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) return
    const current = (share as any).reportCount || 0
    return this.shareRepo.update(id, { reportCount: current + 1 } as any)
  }

  // ========== 批量导入（PanCrawlResource → Share） ==========

  /**
   * 批量导入爬取资源到 Share 表
   * - 自动识别平台
   * - urlHash 去重
   * - sourceType='crawl'
   */
  async batchImport(userId: string, resources: Array<{
    title: string
    url: string
    categoryId: string
    description?: string
    extractCode?: string
    taskId?: string
    searchQuery?: string
  }>) {
    const result = { imported: 0, skipped: 0, failed: 0, errors: [] as string[] }

    logInfo(`[ShareService.batchImport] 开始批量导入，共 ${resources.length} 条资源`)

    for (const resource of resources) {
      try {
        const platform = detectPlatform(resource.url)
        const urlHash = createHash('sha256').update(resource.url.trim()).digest('hex')

        // 去重检查
        const ShareModel = seq.models.Share as any
        const existing = await ShareModel.findOne({ where: { urlHash, deletedAt: null } })
        if (existing) {
          logInfo(`[ShareService.batchImport] 跳过重复资源: ${resource.url}`)
          result.skipped++
          continue
        }

        // 创建分享记录
        await this.shareRepo.create({
          userId,
          title: resource.title.trim(),
          url: resource.url.trim(),
          urlHash,
          platform,
          categoryId: resource.categoryId,
          description: resource.description || null,
          coverImage: null,
          extractCode: resource.extractCode || null,
          scrapedData: null,
          status: SHARE_STATUS.ONLINE,
          sourceType: 'crawl',
          taskId: resource.taskId || null,
          searchQuery: resource.searchQuery || null
        } as any)

        result.imported++
        logInfo(`[ShareService.batchImport] 导入成功: ${resource.title}`)
      } catch (e: any) {
        result.failed++
        const errMsg = e?.message || '导入失败'
        result.errors.push(`${resource.title}: ${errMsg}`)
        logError(`[ShareService.batchImport] 导入失败: ${resource.title}, 错误: ${errMsg}`)
      }
    }

    logInfo(`[ShareService.batchImport] 导入完成: imported=${result.imported}, skipped=${result.skipped}, failed=${result.failed}`)
    return result
  }
}

export const shareService = new ShareService()