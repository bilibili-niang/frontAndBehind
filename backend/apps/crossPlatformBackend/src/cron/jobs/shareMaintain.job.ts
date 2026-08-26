/**
 * Share 维护定时任务
 *
 * 迁移自旧 service/Cron/schedulerService.ts 的 3 个内置任务（审查修正 #1）：
 *   1. 长期无访问 share 自动下架（原 24h 周期，幂等可安全缩短）
 *   2. 举报阈值自动下架（原 30 分钟）
 *   3. 分类统计巡检（原每小时）
 *
 * 合并为单 job 串行执行，默认 30 分钟间隔；三项均幂等，可通过 config 关闭单项。
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import seq from '@/config/db'
import { SHARE_STATUS } from '@/config/shareEnums'
import { info as logInfo, detailOnlyLogger } from '@/config/log4j'
import { Op } from 'sequelize'

const DAY = 24 * 60 * 60 * 1000
const OFFLINE_CUTOFF_DAYS = 30
const REPORT_THRESHOLD = 10

export interface ShareMaintainConfig {
  /** 启用长期无访问下架 */
  enableOfflineExpire: boolean
  /** 启用举报阈值下架 */
  enableReportThreshold: boolean
  /** 启用分类统计巡检 */
  enableCategoryStats: boolean
}

export class ShareMaintainJob extends BaseJob {
  name = 'Share 维护任务'
  type = 'shareMaintain'
  description = '长期无访问下架 / 举报阈值下架 / 分类统计巡检（原内置调度任务合并）'

  async execute(config: ShareMaintainConfig, context: JobContext): Promise<JobResult> {
    void context
    const { enableOfflineExpire = true, enableReportThreshold = true, enableCategoryStats = true } = config || {}
    const messages: string[] = []

    if (enableOfflineExpire) {
      const cutoff = new Date(Date.now() - OFFLINE_CUTOFF_DAYS * DAY)
      const ShareModel = seq.models.Share as any
      const [count] = await ShareModel.update(
        { status: SHARE_STATUS.OFFLINE },
        {
          where: {
            status: SHARE_STATUS.ONLINE,
            viewCount: 0,
            createdAt: { [Op.lt]: cutoff } as any
          }
        }
      )
      if (count > 0) {
        messages.push(`无访问下架 ${count} 条`)
        detailOnlyLogger.trace(`[ShareMaintainJob] 无访问下架 ${count} 条`)
      }
    }

    if (enableReportThreshold) {
      const ShareModel = seq.models.Share as any
      const [count] = await ShareModel.update(
        { status: SHARE_STATUS.OFFLINE },
        {
          where: {
            status: SHARE_STATUS.ONLINE,
            reportCount: { [Op.gte]: REPORT_THRESHOLD } as any
          }
        }
      )
      if (count > 0) {
        messages.push(`举报下架 ${count} 条`)
        detailOnlyLogger.trace(`[ShareMaintainJob] 举报下架 ${count} 条`)
      }
    }

    if (enableCategoryStats) {
      const ShareModel = seq.models.Share as any
      const total = await ShareModel.count()
      messages.push(`当前 share 总数 ${total}`)
      detailOnlyLogger.trace(`[ShareMaintainJob] 当前 share 总数 ${total}`)
    }

    return {
      success: true,
      message: messages.length ? messages.join('，') : '执行完成，无需处理项',
      data: { messages }
    }
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'enableOfflineExpire', label: '长期无访问自动下架', type: 'boolean', default: true },
        { key: 'enableReportThreshold', label: '举报阈值自动下架', type: 'boolean', default: true },
        { key: 'enableCategoryStats', label: '分类统计巡检', type: 'boolean', default: true }
      ]
    }
  }
}
