/**
 * 数据清理定时任务
 *
 * - 清理 cron_log 过期日志（保留天数可配）。来源：.docs/08-26/定时任务系统需求实现文档.md §10.2
 * - 清理 app_log 应用日志（表大小超阈值时分批删除最旧数据至目标大小）
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import CronLogRepository from '@/repository/CronLogRepository'
import AppLogRepository from '@/repository/AppLogRepository'
import { info as logInfo, detailOnlyLogger } from '@/config/log4j'

export interface DataCleanConfig {
  /** 日志保留天数 */
  logRetentionDays: number
  /** app_log 表大小上限（MB），超过触发清理 */
  appLogMaxSizeMB: number
  /** app_log 清理目标大小（MB） */
  appLogTargetSizeMB: number
}

const DAY = 24 * 60 * 60 * 1000

export class DataCleanJob extends BaseJob {
  name = '数据清理'
  type = 'dataClean'
  description = '清理定时任务执行日志、应用日志等过期数据'

  async execute(config: DataCleanConfig, context: JobContext): Promise<JobResult> {
    void context
    const retentionDays = Math.max(1, Number(config?.logRetentionDays) || 90)
    const cutoff = new Date(Date.now() - retentionDays * DAY)

    const repo = new CronLogRepository()
    const deleted = await repo.deleteBefore(cutoff)
    detailOnlyLogger.trace(`[DataCleanJob] 清理 ${deleted} 条 ${retentionDays} 天前的执行日志`)

    // app_log 按表大小清理：超上限则分批删最旧至目标大小
    const maxSizeMB = Math.max(10, Number(config?.appLogMaxSizeMB) || 100)
    const targetSizeMB = Math.max(1, Number(config?.appLogTargetSizeMB) || 50)
    const appLogRepo = new AppLogRepository()
    const currentSizeMB = await appLogRepo.getSizeMB()
    let appLogDeleted = 0
    if (currentSizeMB > maxSizeMB) {
      appLogDeleted = await appLogRepo.cleanToSize(targetSizeMB)
      detailOnlyLogger.trace(
        `[DataCleanJob] app_log 当前 ${currentSizeMB.toFixed(1)}MB 超过 ${maxSizeMB}MB，已删除 ${appLogDeleted} 条最旧日志（目标 ${targetSizeMB}MB）`
      )
    }

    return {
      success: true,
      message: `清理完成，删除 ${deleted} 条过期执行日志（保留 ${retentionDays} 天）` +
        (currentSizeMB > maxSizeMB ? `；app_log ${currentSizeMB.toFixed(1)}MB 超限，删除 ${appLogDeleted} 条最旧日志` : `；app_log ${currentSizeMB.toFixed(1)}MB 未超限`),
      data: { deleted, retentionDays, appLogDeleted, appLogSizeMB: Number(currentSizeMB.toFixed(1)) }
    }
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'logRetentionDays', label: '日志保留天数', type: 'number', default: 90, min: 1, max: 365, required: true },
        { key: 'appLogMaxSizeMB', label: '应用日志表大小上限(MB)', type: 'number', default: 100, min: 10, max: 10000, required: false },
        { key: 'appLogTargetSizeMB', label: '应用日志清理目标大小(MB)', type: 'number', default: 50, min: 1, max: 5000, required: false }
      ]
    }
  }
}
