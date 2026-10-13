/**
 * 数据清理定时任务
 *
 * - 清理 cron_log 过期日志（保留天数可配）。来源：.docs/08-26/定时任务系统需求实现文档.md §10.2
 * - 清理 app_log 应用日志（表大小超阈值时分批删除最旧数据至目标大小）
 * - 清理过期已读用户消息（0925 消息盒子，保留天数可配；未读不清理）
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import CronLogRepository from '@/repository/CronLogRepository'
import AppLogRepository from '@/repository/AppLogRepository'
import messageRepository from '@/repository/MessageRepository'
import db from '@/config/db'
import { Op } from 'sequelize'
import { info as logInfo, detailOnlyLogger } from '@/config/log4j'

export interface DataCleanConfig {
  /** 日志保留天数 */
  logRetentionDays: number
  /** app_log 表大小上限（MB），超过触发清理 */
  appLogMaxSizeMB: number
  /** app_log 清理目标大小（MB） */
  appLogTargetSizeMB: number
  /** 已读用户消息保留天数（0925 消息盒子；未读不受影响） */
  messageReadRetentionDays: number
  /** 硬删「确定性失效(linkStatus=2)且无树」的资源（2026-10-13 用户拍板：确定无树即可硬删）
   *  只删 2=失效（探测器确定性判死：分享已取消/内容失效），不动 3=ERROR（网络抖动不确定） */
  hardDeleteDeadNoTree: boolean
}

const DAY = 24 * 60 * 60 * 1000

export class DataCleanJob extends BaseJob {
  name = '数据清理'
  type = 'dataClean'
  description = '清理定时任务执行日志、应用日志、过期已读消息等过期数据'

  async execute(config: DataCleanConfig, context: JobContext): Promise<JobResult> {
    void context
    const retentionDays = Math.max(1, Number(config?.logRetentionDays) || 90)
    const cutoff = new Date(Date.now() - retentionDays * DAY)

    const repo = new CronLogRepository()
    const deleted = await repo.deleteBefore(cutoff)
    detailOnlyLogger.trace(`[DataCleanJob] 清理 ${deleted} 条 ${retentionDays} 天前的执行日志`)

    // app_log 按表大小清理：超上限则分批删最旧至目标大小，删后物理压缩
    const maxSizeMB = Math.max(10, Number(config?.appLogMaxSizeMB) || 100)
    const targetSizeMB = Math.max(1, Number(config?.appLogTargetSizeMB) || 50)
    const appLogRepo = new AppLogRepository()
    const currentSizeMB = await appLogRepo.getSizeMB()
    let appLogDeleted = 0
    let appLogFinalSizeMB = currentSizeMB
    if (currentSizeMB > maxSizeMB) {
      appLogDeleted = await appLogRepo.cleanToSize(targetSizeMB)
      // DELETE 只标记行不缩表（实测删 4.7w 行 information_schema 仍报 136MB），
      // 每次清理后 OPTIMIZE 重建，物理大小与统计才真正回落
      await appLogRepo.compactTable()
      appLogFinalSizeMB = await appLogRepo.getSizeMB()
      detailOnlyLogger.trace(
        `[DataCleanJob] app_log 当前 ${currentSizeMB.toFixed(1)}MB 超过 ${maxSizeMB}MB，已删除 ${appLogDeleted} 条最旧日志（目标 ${targetSizeMB}MB），压缩后 ${appLogFinalSizeMB.toFixed(1)}MB`
      )
    }

    // 已读用户消息按保留天数硬删（未读不清理，避免吞掉用户没看的任务回执）
    const messageDays = Math.max(1, Number(config?.messageReadRetentionDays) || 30)
    const messageCutoff = new Date(Date.now() - messageDays * DAY)
    const messageDeleted = await messageRepository.deleteReadBefore(messageCutoff)
    if (messageDeleted > 0) {
      detailOnlyLogger.trace(`[DataCleanJob] 清理 ${messageDeleted} 条 ${messageDays} 天前的已读用户消息`)
    }

    // 硬删「确定性失效且无树」资源：linkStatus=2 是探测器确定性判死（非网络抖动），
    // 无树即无任何展示/内容价值。hasTree 生成列口径（SQL NULL 与 JSON null 都算无树），与建树队列一致
    let deadPurged = 0
    if (config?.hardDeleteDeadNoTree !== false) {
      const Share = db.models.Share
      deadPurged = await Share.destroy({
        where: { deletedAt: null, linkStatus: 2, hasTree: 0 } as never,
        force: true
      })
      if (deadPurged > 0) {
        logInfo(`[DataCleanJob] 硬删 ${deadPurged} 条确定性失效且无树的资源（linkStatus=2）`)
      }
    }

    return {
      success: true,
      message: `清理完成，删除 ${deleted} 条过期执行日志（保留 ${retentionDays} 天）` +
        (currentSizeMB > maxSizeMB
          ? `；app_log ${currentSizeMB.toFixed(1)}MB 超限，删除 ${appLogDeleted} 条最旧日志，压缩后 ${appLogFinalSizeMB.toFixed(1)}MB`
          : `；app_log ${currentSizeMB.toFixed(1)}MB 未超限`) +
        `；已读消息删除 ${messageDeleted} 条（保留 ${messageDays} 天）` +
        `；失效无树硬删 ${deadPurged} 条`,
      data: {
        deleted,
        deadPurged,
        retentionDays,
        appLogDeleted,
        appLogSizeMB: Number(currentSizeMB.toFixed(1)),
        appLogFinalSizeMB: Number(appLogFinalSizeMB.toFixed(1)),
        messageDeleted,
        messageReadRetentionDays: messageDays
      }
    }
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'logRetentionDays', label: '日志保留天数', type: 'number', default: 90, min: 1, max: 365, required: true },
        { key: 'appLogMaxSizeMB', label: '应用日志表大小上限(MB)', type: 'number', default: 100, min: 10, max: 10000, required: false },
        { key: 'appLogTargetSizeMB', label: '应用日志清理目标大小(MB)', type: 'number', default: 50, min: 1, max: 5000, required: false },
        { key: 'messageReadRetentionDays', label: '已读消息保留天数', type: 'number', default: 30, min: 1, max: 365, required: false },
        { key: 'hardDeleteDeadNoTree', label: '硬删「确定性失效且无树」资源', type: 'boolean', default: true }
      ]
    }
  }
}
