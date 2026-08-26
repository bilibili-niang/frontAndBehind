import { Op } from 'sequelize'
import PanCrawlTaskRepository from '@/repository/PanCrawlTaskRepository'
import ShareRepository from '@/repository/ShareRepository'
import { BusinessError } from '@behind/utils'
import { detectPlatform, SHARE_STATUS } from '@/config/shareEnums'
import seq from '@/config/db'
import { realtimeEventBus } from '@/realtime/eventBus'
import { createPanCrawlEventKey } from '@/realtime/eventKey'
import { MovieKeywordCollector } from './search/movieKeywordCollector'
import { extractPanLinks, getUrlHash } from './search/panLinkExtractor'
import { providerRegistry } from './search/providerRegistry'
import { providerConfigService } from './search/providerConfigService'
import type { PanCrawlSearchProvider } from './search/types'
import { info as logInfo, error as logError, cron as cronLog, detailOnlyLogger } from '@/config/log4j'

export interface CreatePanCrawlTaskInput {
  mode: 'auto' | 'manual'
  keywords?: string[]
  keywordLimit?: number
  pageLimit?: number
  enableAutoKeyword?: boolean
  searchSuffix?: string
  remark?: string
  providerId?: string  // 可选，指定使用哪个搜索提供者
}

export interface ListPanCrawlTaskQuery {
  current?: number
  size?: number
  keyword?: string
  status?: string
  mode?: string
}

export interface KeywordProvider {
  collect(input: { keywordLimit: number; pageLimit: number }): Promise<string[]>
}

const TERMINAL_STATUSES = ['success', 'failed', 'canceled']

export default class PanCrawlService {
  private taskRepo = new PanCrawlTaskRepository()
  private shareRepo = new ShareRepository()
  private readonly keywordProvider: KeywordProvider
  private defaultCategoryId: string | null = null
  private initialized = false

  constructor(options: { keywordProvider?: KeywordProvider } = {}) {
    // 默认使用 MovieKeywordCollector，从多个来源聚合热门电影
    this.keywordProvider = options.keywordProvider || new MovieKeywordCollector()
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await providerConfigService.initialize()
      this.initialized = true
    }
  }

  private async getSearchProvider(providerId?: string): Promise<PanCrawlSearchProvider> {
    await this.ensureInitialized()
    
    // 如果指定了providerId，使用指定的提供者
    if (providerId) {
      const provider = providerRegistry.get(providerId)
      if (!provider) {
        throw new BusinessError(`搜索提供者 ${providerId} 不存在或未启用`, 400)
      }
      return provider.provider
    }
    
    // 否则使用默认提供者
    const defaultProvider = providerRegistry.getDefault()
    if (!defaultProvider) {
      throw new BusinessError('没有可用的搜索提供者，请先配置搜索接口', 500)
    }
    return defaultProvider.provider
  }

  async createTask(userId: string, data: CreatePanCrawlTaskInput) {
    if (!data.mode) throw new BusinessError('爬取模式必填', 400)
    const keywords = data.mode === 'manual'
      ? [...new Set((data.keywords || []).map(item => item.trim()).filter(Boolean))]
      : []
    if (data.mode === 'manual' && keywords.length === 0) {
      throw new BusinessError('手动模式下关键词不能为空', 400)
    }

    // 立即设置为 running，避免异步 runTask 更新前的竞态条件
    const task = await this.taskRepo.create({
      mode: data.mode,
      status: 'running',
      keywordLimit: data.keywordLimit ?? null,
      pageLimit: data.pageLimit ?? null,
      searchSuffix: data.searchSuffix ?? null,
      keywords: keywords.length ? JSON.stringify(keywords) : null,
      totalKeywords: keywords.length,
      processedKeywords: 0,
      successCount: 0,
      failCount: 0,
      panLinkCount: 0,
      remark: data.remark ?? null,
      errorMessage: null,
      providerId: data.providerId ?? null,
      createdBy: userId,
      finishedAt: null
    } as any)
    detailOnlyLogger.trace(`[PanCrawlService.createTask] 任务创建成功: ${(task as any).id}, status=running`)

    await this.publishRealtime({
      key: createPanCrawlEventKey((task as any).id, 'status'),
      data: this.toProgress(task)
    })
    void this.runTask((task as any).id).catch((err: any) => {
      void this.updateTask((task as any).id, {
        status: 'failed',
        errorMessage: err?.message || '任务启动失败',
        finishedAt: new Date()
      }).catch(() => undefined)
    })
    return task
  }

  async runTask(taskId: string) {
    const task = await this.getTask(taskId)
    try {
      const searchProvider = await this.getSearchProvider((task as any).providerId)
      const input = await this.resolveKeywords(task)
      detailOnlyLogger.trace(`[PanCrawlService.runTask] 任务 ${taskId} 开始，关键词: ${JSON.stringify(input)}`)
      cronLog(`[PanCrawl] 任务 ${taskId} 开始，${input.length} 个关键词`)
      await this.updateTask(taskId, { status: 'running', totalKeywords: input.length, errorMessage: null })
      let successCount = 0
      let failCount = 0
      let totalLinksFound = 0  // 累计提取到的链接数（包括去重的）
      let rateLimitErrorLogged = false
      for (const [index, keyword] of input.entries()) {
        const query = [keyword, (task as any).searchSuffix].filter(Boolean).join(' ').trim()
        detailOnlyLogger.trace(`[PanCrawlService.runTask] 处理关键词 [${index + 1}/${input.length}]: ${query}`)
        cronLog(`[PanCrawl] [${index + 1}/${input.length}] ${keyword}`)
        try {
          const results = []
          const pageLimit = Math.max(1, Number((task as any).pageLimit || 1))
          for (let page = 1; page <= pageLimit; page += 1) {
            detailOnlyLogger.trace(`[PanCrawlService.runTask] 搜索第 ${page} 页...`)
            const result = await searchProvider.search(query, page)
            detailOnlyLogger.trace(`[PanCrawlService.runTask] 搜索返回 ${result.results.length} 条结果`)
            // 打印前 3 条结果的 URL 用于调试
            result.results.slice(0, 3).forEach((r, i) => {
              detailOnlyLogger.trace(`[PanCrawlService.runTask] 结果 ${i + 1}: ${r.url}`)
            })
            results.push(...result.results)
          }
          detailOnlyLogger.trace(`[PanCrawlService.runTask] 开始提取网盘链接...`)
          const links = extractPanLinks(results)
          detailOnlyLogger.trace(`[PanCrawlService.runTask] 提取到 ${links.length} 条网盘链接`)
          cronLog(`[PanCrawl] 提取到 ${links.length} 条网盘链接`)
          links.forEach((link, i) => {
            detailOnlyLogger.trace(`[PanCrawlService.runTask] 链接 ${i + 1}: ${link.url} (${link.source})`)
          })
          for (const link of links) await this.persistResource(taskId, keyword, query, link)
          totalLinksFound += links.length  // 累加提取到的链接数
          successCount += 1
          await this.updateTask(taskId, {
            processedKeywords: index + 1,
            successCount,
            failCount,
            panLinkCount: totalLinksFound  // 使用累加值
          })
        } catch (error: any) {
          const errMsg = error?.message || '关键词处理失败'
          if (errMsg.includes('429') && !rateLimitErrorLogged) {
            logError(`[PanCrawlService.runTask] SerpAPI 触发限流(429)，后续关键词将跳过并累计失败`)
            rateLimitErrorLogged = true
          } else if (!errMsg.includes('429')) {
            logError(`[PanCrawlService.runTask] 关键词 "${keyword}" 处理失败: ${errMsg}`)
          }
          failCount += 1
          await this.updateTask(taskId, {
            processedKeywords: index + 1,
            successCount,
            failCount,
            errorMessage: errMsg
          })
        }
      }
      detailOnlyLogger.trace(`[PanCrawlService.runTask] 任务 ${taskId} 完成，成功: ${successCount}, 失败: ${failCount}`)
      cronLog(`[PanCrawl] 任务完成: 成功 ${successCount}, 失败 ${failCount}, 提取链接 ${totalLinksFound} 条`)
      await this.updateTask(taskId, { status: 'success', finishedAt: new Date() })
    } catch (error: any) {
      logError(`[PanCrawlService.runTask] 任务 ${taskId} 失败: ${error?.message}`)
      cronLog(`[PanCrawl] 任务失败: ${error?.message}`)
      await this.updateTask(taskId, { status: 'failed', errorMessage: error?.message || '任务执行失败', finishedAt: new Date() })
      throw error
    }
  }

  private async resolveKeywords(task: any) {
    if (task.mode === 'manual') {
      try { return JSON.parse(task.keywords || '[]') as string[] } catch { return [] }
    }
    if (!this.keywordProvider) throw new BusinessError('自动关键词 provider 未配置', 500)
    const keywords = await this.keywordProvider.collect({ keywordLimit: Number(task.keywordLimit || 10), pageLimit: Number(task.pageLimit || 1) })
    return [...new Set(keywords.map(item => item.trim()).filter(Boolean))].slice(0, Number(task.keywordLimit || keywords.length))
  }

  /** 获取或创建默认分类 ID */
  private async getDefaultCategoryId(): Promise<string> {
    if (this.defaultCategoryId) return this.defaultCategoryId

    const ShareCategoryModel = seq.models.ShareCategory as any
    const existing = await ShareCategoryModel.findOne({ where: { deletedAt: null }, order: [['order', 'ASC']] })
    if (existing) {
      this.defaultCategoryId = existing.id
      return this.defaultCategoryId
    }

    // 自动创建默认分类
    const { v4: uuidv4 } = await import('uuid')
    const id = uuidv4().replace(/-/g, '')
    await ShareCategoryModel.create({
      id,
      name: '网盘资源',
      slug: 'pan-resource',
      icon: 'Link',
      order: 0,
      description: '自动爬取的网盘资源'
    })
    this.defaultCategoryId = id
    detailOnlyLogger.trace(`[persistResource] 已创建默认分类: 网盘资源(${id})`)
    return id
  }

  private async persistResource(taskId: string, keyword: string, query: string, link: { url: string; source: string; searchTitle: string }) {
    const urlHash = getUrlHash(link.url)
    detailOnlyLogger.trace(`[persistResource] 检查链接: ${link.url}, urlHash: ${urlHash}`)

    // 在 share 表中去重
    const ShareModel = seq.models.Share as any
    const existing = await ShareModel.findOne({ where: { urlHash, deletedAt: null } })
    if (existing) {
      detailOnlyLogger.trace(`[persistResource] 链接已存在（去重），跳过: ${link.url}`)
      return existing
    }

    const categoryId = await this.getDefaultCategoryId()
    const platform = detectPlatform(link.url)

    detailOnlyLogger.trace(`[persistResource] 写入 share 表: ${link.url}`)
    const share = await this.shareRepo.create({
      userId: 'system',
      title: link.searchTitle || keyword,
      url: link.url,
      urlHash,
      platform,
      categoryId,
      sourceType: 'crawl',
      taskId,
      searchQuery: query,
      source: link.source,
      status: SHARE_STATUS.ONLINE
    } as any)
    detailOnlyLogger.trace(`[persistResource] 写入成功: id=${(share as any).id}`)

    await this.publishRealtime({
      key: createPanCrawlEventKey(taskId, 'resource'),
      data: {
        taskId,
        resource: {
          id: (share as any).id,
          title: (share as any).title,
          platform: (share as any).platform,
          url: (share as any).url
        }
      }
    })
    return share
  }

  private async updateTask(taskId: string, data: Record<string, any>) {
    await this.taskRepo.update(taskId, data)
    const task = await this.getTask(taskId)
    const eventType = data.status ? 'status' : 'progress'
    await this.publishTaskEvent(task, eventType)
    if (TERMINAL_STATUSES.includes(task.status)) {
      await this.publishRealtime({ key: createPanCrawlEventKey(taskId, 'finished'), data: this.toProgress(task) })
    }
    return task
  }

  private async publishRealtime<T>(event: { key: string; data: T }) {
    try {
      await realtimeEventBus.publish(event)
    } catch {
      // 实时推送失败不能回滚已经成功写入的任务状态
    }
  }

  private toProgress(task: any) {
    return {
      taskId: task.id,
      status: task.status,
      totalKeywords: task.totalKeywords,
      processedKeywords: task.processedKeywords,
      successCount: task.successCount,
      failCount: task.failCount,
      panLinkCount: task.panLinkCount,
      updatedAt: task.updatedAt
    }
  }

  private async publishTaskEvent(task: any, event: 'status' | 'progress') {
    await this.publishRealtime({ key: createPanCrawlEventKey(task.id, event), data: this.toProgress(task) })
  }

  async getTask(taskId: string) {
    const task = await this.taskRepo.findById(taskId)
    if (!task) throw new BusinessError('任务不存在', 404)
    return task
  }

  async getTaskProgress(taskId: string) {
    return this.toProgress(await this.getTask(taskId))
  }

  async recoverStaleTasks() {
    const staleTasks = await (seq.models.PanCrawlTask as any).findAll({
      where: {
        status: ['pending', 'running'],
        deletedAt: null
      },
      order: [['createdAt', 'ASC']]
    })
    if (staleTasks.length === 0) return
    for (const task of staleTasks) {
      void this.runTask(task.id).catch(() => undefined)
    }
  }

  async listTasks(query: ListPanCrawlTaskQuery) {
    const where: any = {}
    if (query.status) where.status = query.status
    if (query.mode) where.mode = query.mode
    if (query.keyword?.trim()) where.remark = { [Op.like]: `%${query.keyword.trim()}%` }
    return this.taskRepo.paginate({ current: query.current || 1, size: query.size || 20 }, { where, order: [['createdAt', 'DESC']] })
  }
}

export const panCrawlService = new PanCrawlService()
