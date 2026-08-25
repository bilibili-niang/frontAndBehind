import { createHash } from 'crypto'
import PanCrawlTaskRepository from '@/repository/PanCrawlTaskRepository'
import PanCrawlResourceRepository from '@/repository/PanCrawlResourceRepository'
import { BusinessError } from '@behind/utils'
import { detectPlatform } from '@/config/shareEnums'

export interface CreatePanCrawlTaskInput {
  mode: 'auto' | 'manual'
  keywords?: string[]
  keywordLimit?: number
  pageLimit?: number
  enableAutoKeyword?: boolean
  searchSuffix?: string
  remark?: string
}

export interface ListPanCrawlTaskQuery {
  current?: number
  size?: number
  keyword?: string
  status?: string
  mode?: string
}

export interface ListPanCrawlResourceQuery {
  current?: number
  size?: number
  keyword?: string
  platform?: string
  source?: string
  taskId?: string
}

export default class PanCrawlService {
  private taskRepo = new PanCrawlTaskRepository()
  private resourceRepo = new PanCrawlResourceRepository()

  async createTask(userId: string, data: CreatePanCrawlTaskInput) {
    if (!data.mode) throw new BusinessError('爬取模式必填', 400)
    if (data.mode === 'manual') {
      if (!Array.isArray(data.keywords) || data.keywords.length === 0) {
        throw new BusinessError('手动模式下关键词不能为空', 400)
      }
    }

    return this.taskRepo.create({
      mode: data.mode,
      status: 'pending',
      keywordLimit: data.keywordLimit ?? null,
      pageLimit: data.pageLimit ?? null,
      searchSuffix: data.searchSuffix ?? null,
      totalKeywords: data.mode === 'manual' ? (data.keywords?.length ?? 0) : 0,
      processedKeywords: 0,
      successCount: 0,
      failCount: 0,
      panLinkCount: 0,
      remark: data.remark ?? null,
      errorMessage: null,
      createdBy: userId,
      finishedAt: null
    } as any)
  }

  async getTask(taskId: string) {
    const task = await this.taskRepo.findById(taskId)
    if (!task) throw new BusinessError('任务不存在', 404)
    return task
  }

  async getTaskProgress(taskId: string) {
    const task = await this.getTask(taskId)
    return {
      taskId: (task as any).id,
      status: (task as any).status,
      totalKeywords: (task as any).totalKeywords,
      processedKeywords: (task as any).processedKeywords,
      successCount: (task as any).successCount,
      failCount: (task as any).failCount,
      panLinkCount: (task as any).panLinkCount,
      updatedAt: (task as any).updatedAt
    }
  }

  async listTasks(query: ListPanCrawlTaskQuery) {
    const where: any = {}
    if (query.status) where.status = query.status
    if (query.mode) where.mode = query.mode

    return this.taskRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order: [['createdAt', 'DESC']] }
    )
  }

  async listResources(query: ListPanCrawlResourceQuery) {
    const where: any = {}
    if (query.taskId) where.taskId = query.taskId
    if (query.platform) where.platform = query.platform
    if (query.source) where.source = query.source

    return this.resourceRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order: [['createdAt', 'DESC']] }
    )
  }

  async getResource(resourceId: string) {
    const resource = await this.resourceRepo.findById(resourceId)
    if (!resource) throw new BusinessError('资源不存在', 404)
    return resource
  }
}

export const panCrawlService = new PanCrawlService()
