/**
 * 网盘资源爬取定时任务
 *
 * 来源：.docs/08-26/定时任务系统需求实现文档.md §6.2.2（审查修订版）
 *
 * 流程：
 * 1. 检查是否有运行中的爬取任务（有则跳过本次）
 * 2. 创建 auto 模式爬取任务（PanCrawlService.createTask 内部自动异步 runTask）
 * 3. 轮询等待任务完成（5s 间隔，默认 30 分钟超时）
 * 4. 可选：将爬取结果批量导入 Share 表（去重由 batchImport 内部处理）
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'
import { shareService } from '@/service/Share/ShareService'
import { shareCategoryService } from '@/service/Share/ShareCategoryService'
import { info as logInfo, error as logError } from '@/config/log4j'
import { logCron } from '@/service/Cron/CronLogger'

export interface PanCrawlConfig {
  /** 关键词数量上限 */
  keywordLimit: number
  /** 每个关键词的搜索页数 */
  pageLimit: number
  /** 是否自动导入到 Share 表 */
  autoImport: boolean
  /** 导入目标分类 ID（缺省取排序第一个分类） */
  categoryId?: string
  /** 搜索后缀（追加到每个关键词之后） */
  searchSuffix?: string
}

const POLL_INTERVAL_MS = 5 * 1000
const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000

export class PanCrawlJob extends BaseJob {
  name = '网盘资源爬取'
  type = 'panCrawl'
  description = '从豆瓣等网站获取热门影视关键词，自动搜索并提取网盘资源链接'

  async execute(config: PanCrawlConfig, context: JobContext): Promise<JobResult> {
    const { keywordLimit = 20, pageLimit = 1, autoImport = true, categoryId, searchSuffix } = config || {}

    logInfo(`[PanCrawlJob] 开始执行 job=${context.jobId} trigger=${context.triggerType} 配置: keywordLimit=${keywordLimit}, pageLimit=${pageLimit}, autoImport=${autoImport}`)

    // 1. 检查是否有正在运行的爬取任务
    const runningTasks = await panCrawlService.listTasks({ status: 'running', current: 1, size: 1 })
    if (runningTasks.records.length > 0) {
      const message = '已有爬取任务在运行，跳过本次执行'
      logInfo(`[PanCrawlJob] ${message}`)
      await logCron({
        jobId: context.jobId,
        jobName: '网盘资源爬取',
        jobType: 'panCrawl',
        triggerType: context.triggerType,
        level: 'skip',
        message
      })
      return { success: true, message }
    }

    // 2. 创建自动爬取任务（内部自动异步启动）
    await logCron({
      jobId: context.jobId,
      jobName: '网盘资源爬取',
      jobType: 'panCrawl',
      triggerType: context.triggerType,
      level: 'step',
      message: `配置: keywordLimit=${keywordLimit}, pageLimit=${pageLimit}, autoImport=${autoImport}`
    })

    const task = await panCrawlService.createTask('system', {
      mode: 'auto',
      keywordLimit,
      pageLimit,
      searchSuffix,
      remark: `定时任务触发（${context.triggerType}）`
    })
    const taskId = (task as any).id
    logInfo(`[PanCrawlJob] 爬取任务已创建: ${taskId}`)

    await logCron({
      jobId: context.jobId,
      jobName: '网盘资源爬取',
      jobType: 'panCrawl',
      triggerType: context.triggerType,
      level: 'step',
      message: `爬取任务已创建: ${taskId}`
    })

    // 3. 等待任务完成
    const result = await this.waitForTaskComplete(taskId, DEFAULT_TIMEOUT_MS)
    logInfo(`[PanCrawlJob] 爬取任务完成: panLinkCount=${result.panLinkCount}`)

    await logCron({
      jobId: context.jobId,
      jobName: '网盘资源爬取',
      jobType: 'panCrawl',
      triggerType: context.triggerType,
      level: 'step',
      message: `爬取完成，提取链接 ${result.panLinkCount} 条`,
      data: { panLinkCount: result.panLinkCount }
    })

    // 4. 可选：自动导入到 Share 表
    let importedCount = 0
    let skippedCount = 0
    if (autoImport && result.panLinkCount > 0) {
      const importResult = await this.importToShare(taskId, categoryId)
      importedCount = importResult.imported
      skippedCount = importResult.skipped
      logInfo(`[PanCrawlJob] 自动导入完成: imported=${importedCount}, skipped=${skippedCount}`)

      await logCron({
        jobId: context.jobId,
        jobName: '网盘资源爬取',
        jobType: 'panCrawl',
        triggerType: context.triggerType,
        level: 'step',
        message: `自动导入完成: 导入 ${importedCount} 条，跳过重复 ${skippedCount} 条`,
        data: { importedCount, skippedCount }
      })
    }

    return {
      success: true,
      message: `爬取完成，提取链接 ${result.panLinkCount} 条，导入 ${importedCount} 条（跳过重复 ${skippedCount} 条）`,
      data: {
        taskId,
        panLinkCount: result.panLinkCount,
        importedCount,
        skippedCount
      }
    }
  }

  /** 轮询等待爬取任务进入终态 */
  private async waitForTaskComplete(taskId: string, timeoutMs: number): Promise<{ status: string; panLinkCount: number; errorMessage: string | null }> {
    const startTime = Date.now()

    while (Date.now() - startTime < timeoutMs) {
      const task: any = await panCrawlService.getTask(taskId)

      if (['success', 'failed', 'canceled'].includes(task.status)) {
        if (task.status !== 'success') {
          throw new Error(`爬取任务${task.status === 'failed' ? '失败' : '已取消'}: ${task.errorMessage || '无详细信息'}`)
        }
        return { status: task.status, panLinkCount: task.panLinkCount || 0, errorMessage: task.errorMessage }
      }

      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
    }

    throw new Error('爬取任务超时（30 分钟）')
  }

  /** 导入爬取结果到 Share 表 */
  private async importToShare(taskId: string, categoryId?: string): Promise<{ imported: number; skipped: number }> {
    const resources = await panCrawlService.listResources({ taskId, current: 1, size: 100 })
    if (resources.records.length === 0) return { imported: 0, skipped: 0 }

    let finalCategoryId = categoryId || await this.getDefaultCategoryId()
    if (!finalCategoryId) {
      logInfo('[PanCrawlJob] 未找到导入分类，自动创建默认分类"网盘资源"')
      finalCategoryId = await this.createDefaultCategoryId()
    }

    const result = await shareService.batchImport('system', resources.records.map((r: any) => ({
      title: r.movieName,
      url: r.panUrl,
      categoryId: finalCategoryId,
      taskId: r.taskId,
      searchQuery: r.searchQuery || undefined
    })))

    return { imported: result.imported, skipped: result.skipped }
  }

  /** 兜底取排序第一个分类（原稿返回假值，已修正） */
  private async getDefaultCategoryId(): Promise<string | null> {
    try {
      const list: any[] = await shareCategoryService.listAll()
      return list?.[0]?.id ?? null
    } catch (err) {
      logError('[PanCrawlJob] 获取默认分类失败:', err)
      return null
    }
  }

  /** 创建默认分类 */
  private async createDefaultCategoryId(): Promise<string> {
    const { v4: uuidv4 } = await import('uuid')
    const seq = (await import('@/config/db')).default
    const id = uuidv4().replace(/-/g, '')
    await seq.query(
      'INSERT INTO shareCategory (id, name, slug, icon, `order`, description, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())',
      [id, '网盘资源', 'pan-resource', 'Link', 0, '自动爬取的网盘资源']
    )
    logInfo(`[PanCrawlJob] 已创建默认分类: 网盘资源(${id})`)
    return id
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'keywordLimit', label: '关键词数量', type: 'number', default: 20, min: 1, max: 50, required: true },
        { key: 'pageLimit', label: '搜索页数', type: 'number', default: 1, min: 1, max: 5, required: true },
        { key: 'autoImport', label: '自动导入到 Share 表', type: 'boolean', default: true },
        { key: 'categoryId', label: '导入分类 ID（留空取第一个分类）', type: 'string' },
        { key: 'searchSuffix', label: '搜索后缀', type: 'string', placeholder: '如：4K 夸克网盘 百度网盘 阿里云盘' }
      ]
    }
  }
}
