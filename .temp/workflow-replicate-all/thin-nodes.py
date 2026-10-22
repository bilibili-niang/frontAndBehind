# -*- coding: utf-8 -*-
"""消除节点与 job 的复制实现：节点改薄调用下沉后的 service（2026-10-22 审查整改）。"""
import io

def load(p): return io.open(p, encoding='utf-8').read()
def save(p, s): io.open(p, 'w', encoding='utf-8', newline='').write(s)

def rep(p, pairs):
    s = load(p)
    for old, new in pairs:
        assert old in s, (p, old[:60])
        s = s.replace(old, new, 1)
    save(p, s)
    print('thinned', p)

# ---- panCrawl.job：守卫块改调 service ----
rep('cron/jobs/panCrawl.job.ts', [(
"""    // 1. 检查是否有正在运行的爬取任务（超 3 分钟无进度更新视为僵尸：标失败后继续执行新任务）
    const runningTasks = await panCrawlService.listTasks({ status: 'running', current: 1, size: 1 })
    if (runningTasks.records.length > 0) {
      const running = runningTasks.records[0] as any
      const staleMs = Date.now() - new Date(running.updatedAt).getTime()
      if (staleMs > ZOMBIE_STALE_MS) {
        const message = `运行中任务 ${running.id} 已 ${Math.floor(staleMs / 60000)} 分钟无进度更新，标记失败后重新爬取`
        detailOnlyLogger.trace(`[PanCrawlJob] ${message}`)
        await logCron({
          jobId: context.jobId,
          jobName: '网盘资源爬取',
          jobType: 'panCrawl',
          triggerType: context.triggerType,
          level: 'failed',
          message
        })
        await panCrawlService.failZombieTask(running.id, `僵尸任务兜底：超过 ${ZOMBIE_STALE_MS / 60000} 分钟无进度更新（最后更新 ${new Date(running.updatedAt).toISOString()}）`)
      } else {
        const message = '已有爬取任务在运行，跳过本次执行'
        detailOnlyLogger.trace(`[PanCrawlJob] ${message}`)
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
    }""",
"""    // 1. 僵尸守卫（实现下沉 PanCrawlService.guardZombie，工作流节点共用）：
    //    有 running 任务——超时僵尸标失败放行；活任务在跑则跳过本次
    const guard = await panCrawlService.guardZombie(ZOMBIE_STALE_MS)
    if (!guard.canRun) {
      const message = '已有爬取任务在运行，跳过本次执行'
      detailOnlyLogger.trace(`[PanCrawlJob] ${message}`)
      await logCron({
        jobId: context.jobId,
        jobName: '网盘资源爬取',
        jobType: 'panCrawl',
        triggerType: context.triggerType,
        level: 'skip',
        message
      })
      return { success: true, message }
    }""")])

# ---- dataClean 四节点 ----
rep('service/Workflow/nodes/dataCleanCronLogs.ts', [
    ("""import CronLogRepository from '@/repository/CronLogRepository'""",
     """import { cleanCronLogs } from '@/service/DataCleanService'"""),
    ("""    const retentionDays = Math.max(1, Number(ctx.config.retentionDays) || 90)
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)
    const deleted = await new CronLogRepository().deleteBefore(cutoff)
    return { deleted }""",
     """    const retentionDays = Math.max(1, Number(ctx.config.retentionDays) || 90)
    const deleted = await cleanCronLogs(retentionDays)
    return { deleted }"""),
])
rep('service/Workflow/nodes/dataCleanAppLog.ts', [
    ("""import AppLogRepository from '@/repository/AppLogRepository'""",
     """import { cleanAppLog } from '@/service/DataCleanService'"""),
    ("""    const maxSizeMB = Math.max(10, Number(ctx.config.maxSizeMB) || 100)
    const targetSizeMB = Math.max(1, Number(ctx.config.targetSizeMB) || 50)
    const repo = new AppLogRepository()
    const beforeMB = await repo.getSizeMB()
    let deleted = 0
    if (beforeMB > maxSizeMB) {
      deleted = await repo.cleanToSize(targetSizeMB)
      // DELETE 只标记行不缩表，清理后 OPTIMIZE 重建才真正回落
      await repo.compactTable()
    }
    const afterMB = await repo.getSizeMB()
    return { deleted, beforeMB, afterMB }""",
     """    const maxSizeMB = Math.max(10, Number(ctx.config.maxSizeMB) || 100)
    const targetSizeMB = Math.max(1, Number(ctx.config.targetSizeMB) || 50)
    return cleanAppLog(maxSizeMB, targetSizeMB)"""),
])
rep('service/Workflow/nodes/dataCleanReadMessages.ts', [
    ("""import messageRepository from '@/repository/MessageRepository'""",
     """import { cleanReadMessages } from '@/service/DataCleanService'"""),
    ("""    const retentionDays = Math.max(1, Number(ctx.config.retentionDays) || 30)
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)
    const deleted = await messageRepository.deleteReadBefore(cutoff)
    return { deleted }""",
     """    const retentionDays = Math.max(1, Number(ctx.config.retentionDays) || 30)
    const deleted = await cleanReadMessages(retentionDays)
    return { deleted }"""),
])
rep('service/Workflow/nodes/dataCleanPurgeDeadNoTree.ts', [
    ("""import db from '@/config/db'""",
     """import { purgeDeadNoTree } from '@/service/DataCleanService'"""),
    ("""    void ctx
    const Share = db.models.Share
    const purged = await Share.destroy({
      where: { deletedAt: null, linkStatus: 2, hasTree: 0 } as never,
      force: true
    })
    return { purged }""",
     """    void ctx
    const purged = await purgeDeadNoTree()
    return { purged }"""),
])

# ---- shareMaintain 三节点 ----
rep('service/Workflow/nodes/shareOfflineExpire.ts', [
    ("""import { Op } from 'sequelize'
import seq from '@/config/db'
import { SHARE_STATUS } from '@/config/shareEnums'
import { OFFLINE_CUTOFF_DAYS } from '@/cron/jobs/shareMaintain.job'""",
     """import { OFFLINE_CUTOFF_DAYS, offlineExpire } from '@/service/Share/ShareMaintainService'"""),
    ("""    void ctx
    const cutoff = new Date(Date.now() - OFFLINE_CUTOFF_DAYS * 24 * 60 * 60 * 1000)
    const ShareModel = seq.models.Share as any
    const [count] = await ShareModel.update(
      { status: SHARE_STATUS.OFFLINE },
      { where: { status: SHARE_STATUS.ONLINE, viewCount: 0, createdAt: { [Op.lt]: cutoff } as any } }
    )
    return { count }""",
     """    void ctx
    const count = await offlineExpire()
    return { count }"""),
])
rep('service/Workflow/nodes/shareInvalidPurge.ts', [
    ("""import { Op } from 'sequelize'
import seq from '@/config/db'
import { LINK_STATUS } from '@/config/shareEnums'
import { invalidateSitemapCache } from '@/controller/Share/SeoSitemapController'
import { INVALID_PURGE_BATCH } from '@/cron/jobs/shareMaintain.job'""",
     """import { invalidPurge } from '@/service/Share/ShareMaintainService'"""),
    ("""    const days = Math.min(180, Math.max(3, Math.floor(Number(ctx.config.days) || 14)))
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    const ShareModel = seq.models.Share as any
    const [count] = await ShareModel.update(
      { deletedAt: new Date() },
      {
        where: { deletedAt: null, linkStatus: LINK_STATUS.INVALID, linkCheckedAt: { [Op.lt]: cutoff } as any },
        limit: INVALID_PURGE_BATCH
      } as any
    )
    if (count > 0) invalidateSitemapCache()
    return { count, days }""",
     """    const days = Math.min(180, Math.max(3, Math.floor(Number(ctx.config.days) || 14)))
    const count = await invalidPurge(days)
    return { count, days }"""),
])
rep('service/Workflow/nodes/shareTotalStats.ts', [
    ("""import seq from '@/config/db'""",
     """import { totalStats } from '@/service/Share/ShareMaintainService'"""),
    ("""    void ctx
    const ShareModel = seq.models.Share as any
    const total = await ShareModel.count()
    return { total }""",
     """    void ctx
    const total = await totalStats()
    return { total }"""),
])
print('all thinned')
