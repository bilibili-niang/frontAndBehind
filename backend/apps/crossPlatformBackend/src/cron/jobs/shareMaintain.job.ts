/**
 * Share 维护定时任务
 *
 * 迁移自旧 service/Cron/schedulerService.ts 的内置任务（审查修正 #1）：
 *   1. 长期无访问 share 自动下架（原 24h 周期，幂等可安全缩短）
 *   2. 资源总数巡检（原每小时；曾名「分类统计巡检」，2026-09-29 分类体系退役后正名）
 *   3. 失效链接自动软删（2026-10-10：linkStatus=2 持续 N 天 → 回收站，防死链存量再生）
 *
 * 合并为单 job 串行执行，默认 30 分钟间隔；各项均幂等，可通过 config 关闭单项。
 * 2026-10-22 解耦：三项实现下沉 ShareMaintainService（工作流节点共用），本文件只剩 job 壳。
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import { detailOnlyLogger, info as logInfo } from '@/config/log4j'
import { offlineExpire, invalidPurge, totalStats } from '@/service/Share/ShareMaintainService'

export interface ShareMaintainConfig {
  /** 启用长期无访问下架 */
  enableOfflineExpire: boolean
  /** 启用资源总数巡检（历史键名 enableCategoryStats 已废弃，解构自然忽略） */
  enableTotalStats: boolean
  /** 启用失效链接自动软删（2026-10-10 防再生：复探判定 linkStatus=2 持续 N 天后入回收站，可恢复） */
  enableInvalidPurge: boolean
  /** 失效持续天数阈值（给分享复活留窗口；部署时存量失效均 <7 天，14 天阈值天然无立即误删面） */
  invalidPurgeDays: number
}

export class ShareMaintainJob extends BaseJob {
  name = 'Share 维护任务'
  type = 'shareMaintain'
  description = '长期无访问下架 / 资源总数巡检 / 失效链接自动软删（原内置调度任务合并）'

  async execute(config: ShareMaintainConfig, context: JobContext): Promise<JobResult> {
    void context
    const { enableOfflineExpire = true, enableTotalStats = true, enableInvalidPurge = true } = config || {}
    const invalidPurgeDays = Math.min(180, Math.max(3, Math.floor(Number(config?.invalidPurgeDays) || 14)))
    const messages: string[] = []

    if (enableOfflineExpire) {
      const count = await offlineExpire()
      if (count > 0) {
        messages.push(`无访问下架 ${count} 条`)
        detailOnlyLogger.trace(`[ShareMaintainJob] 无访问下架 ${count} 条`)
      }
    }

    if (enableInvalidPurge) {
      // 失效自动软删（回收站可恢复；linkCheckedAt 早于阈值才删——单次误标有 N 天复活窗口）
      const count = await invalidPurge(invalidPurgeDays)
      if (count > 0) {
        messages.push(`失效链接自动软删 ${count} 条（失效超 ${invalidPurgeDays} 天）`)
        logInfo(`[ShareMaintainJob] 失效自动软删 ${count} 条（阈值 ${invalidPurgeDays} 天）`)
      }
    }

    if (enableTotalStats) {
      const total = await totalStats()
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
        { key: 'enableInvalidPurge', label: '失效链接自动软删（回收站）', type: 'boolean', default: true },
        { key: 'invalidPurgeDays', label: '失效持续天数阈值', type: 'number', default: 14, min: 3, max: 180, required: false },
        { key: 'enableTotalStats', label: '资源总数巡检', type: 'boolean', default: true }
      ]
    }
  }
}
