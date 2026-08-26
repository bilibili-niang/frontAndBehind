/**
 * 数据清理定时任务
 *
 * 清理 cron_log 过期日志（保留天数可配）。来源：.docs/08-26/定时任务系统需求实现文档.md §10.2
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import CronLogRepository from '@/repository/CronLogRepository'
import { info as logInfo, detailOnlyLogger } from '@/config/log4j'

export interface DataCleanConfig {
  /** 日志保留天数 */
  logRetentionDays: number
}

const DAY = 24 * 60 * 60 * 1000

export class DataCleanJob extends BaseJob {
  name = '数据清理'
  type = 'dataClean'
  description = '清理定时任务执行日志等过期数据'

  async execute(config: DataCleanConfig, context: JobContext): Promise<JobResult> {
    void context
    const retentionDays = Math.max(1, Number(config?.logRetentionDays) || 90)
    const cutoff = new Date(Date.now() - retentionDays * DAY)

    const repo = new CronLogRepository()
    const deleted = await repo.deleteBefore(cutoff)
    detailOnlyLogger.trace(`[DataCleanJob] 清理 ${deleted} 条 ${retentionDays} 天前的执行日志`)

    return {
      success: true,
      message: `清理完成，删除 ${deleted} 条过期执行日志（保留 ${retentionDays} 天）`,
      data: { deleted, retentionDays }
    }
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'logRetentionDays', label: '日志保留天数', type: 'number', default: 90, min: 1, max: 365, required: true }
      ]
    }
  }
}
