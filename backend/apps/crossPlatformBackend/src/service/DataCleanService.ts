/**
 * 数据清理服务（2026-10-22 自 DataCleanJob 内联逻辑下沉解耦）：
 * cron job 与工作流 dataClean* 四节点共用同一实现。口径演进只改本文件。
 */
import CronLogRepository from '@/repository/CronLogRepository'
import AppLogRepository from '@/repository/AppLogRepository'
import messageRepository from '@/repository/MessageRepository'
import db from '@/config/db'

const DAY = 24 * 60 * 60 * 1000

/** cron_log 按保留天数硬删。返回删除行数 */
export async function cleanCronLogs(retentionDays = 90): Promise<number> {
  const days = Math.max(1, Math.floor(retentionDays) || 90)
  const cutoff = new Date(Date.now() - days * DAY)
  return new CronLogRepository().deleteBefore(cutoff)
}

/** app_log 超上限分批删最旧至目标大小 + OPTIMIZE 物理压缩（未超限不动作）。
 * DELETE 只标记行不缩表（实测删 4.7w 行 information_schema 仍报 136MB），
 * 每次清理后 OPTIMIZE 重建，物理大小与统计才真正回落。 */
export async function cleanAppLog(maxSizeMB = 100, targetSizeMB = 50): Promise<{ deleted: number; beforeMB: number; afterMB: number }> {
  const max = Math.max(10, Number(maxSizeMB) || 100)
  const target = Math.max(1, Number(targetSizeMB) || 50)
  const repo = new AppLogRepository()
  const beforeMB = await repo.getSizeMB()
  let deleted = 0
  if (beforeMB > max) {
    deleted = await repo.cleanToSize(target)
    await repo.compactTable()
  }
  const afterMB = await repo.getSizeMB()
  return { deleted, beforeMB, afterMB }
}

/** 已读用户消息按保留天数硬删（未读不清理，避免吞掉用户没看的任务回执）。返回删除行数 */
export async function cleanReadMessages(retentionDays = 30): Promise<number> {
  const days = Math.max(1, Math.floor(retentionDays) || 30)
  const cutoff = new Date(Date.now() - days * DAY)
  return messageRepository.deleteReadBefore(cutoff)
}

/** 硬删「确定性失效且无树」资源：linkStatus=2 是探测器确定性判死（非网络抖动），
 * 无树即无任何展示/内容价值。hasTree 生成列口径（SQL NULL 与 JSON null 都算无树），与建树队列一致 */
export async function purgeDeadNoTree(): Promise<number> {
  const Share = db.models.Share
  return Share.destroy({
    where: { deletedAt: null, linkStatus: 2, hasTree: 0 } as never,
    force: true
  })
}

/** 刷新落地页聚合快照（cron_config key = 'landing_summary_snapshot'，供 landingSummary 接口直接读取） */
export async function refreshLandingSnapshot(): Promise<void> {
  const { shareService } = await import('@/service/Share/ShareService')
  await shareService.refreshLandingSnapshot()
}

/** 刷新 sitemap XML 快照（cron_config key = 'sitemap_snapshot:<host>'，按站点分份，供 getSitemapXml 接口直接读取） */
export async function refreshSitemapSnapshot(): Promise<void> {
  const { refreshSitemapSnapshot } = await import('@/service/Share/SeoSitemapService')
  await refreshSitemapSnapshot()
}
