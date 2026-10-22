/**
 * Share 维护服务（2026-10-22 自 ShareMaintainJob 内联逻辑下沉解耦）：
 * cron job 与工作流 shareOfflineExpire/shareInvalidPurge/shareTotalStats 节点共用同一实现。
 * 口径演进只改本文件。
 */
import { Op } from 'sequelize'
import seq from '@/config/db'
import { SHARE_STATUS, LINK_STATUS } from '@/config/shareEnums'
import { invalidateSitemapCache } from '@/controller/Share/SeoSitemapController'

const DAY = 24 * 60 * 60 * 1000
/** 无访问下架阈值：上线超 30 天且 0 浏览 */
export const OFFLINE_CUTOFF_DAYS = 30
/** 失效软删单轮上限（shareMaintain 30 分钟一拍，大存量分多轮消化，避免单轮长事务） */
export const INVALID_PURGE_BATCH = 2000

/** 无访问自动下架：上线超 30 天且 0 浏览 → 下架。返回下架条数 */
export async function offlineExpire(): Promise<number> {
  const cutoff = new Date(Date.now() - OFFLINE_CUTOFF_DAYS * DAY)
  const ShareModel = seq.models.Share as any
  const [count] = await ShareModel.update(
    { status: SHARE_STATUS.OFFLINE },
    { where: { status: SHARE_STATUS.ONLINE, viewCount: 0, createdAt: { [Op.lt]: cutoff } as any } }
  )
  return count
}

/** 失效自动软删：失效（linkStatus=2）持续超阈值的资源入回收站（可恢复），单批有界。
 * 软删后失效 sitemap 缓存（与 job 原行为一致）。返回软删条数 */
export async function invalidPurge(days = 14): Promise<number> {
  const threshold = Math.min(180, Math.max(3, Math.floor(days) || 14))
  const cutoff = new Date(Date.now() - threshold * DAY)
  const ShareModel = seq.models.Share as any
  const [count] = await ShareModel.update(
    { deletedAt: new Date() },
    {
      where: { deletedAt: null, linkStatus: LINK_STATUS.INVALID, linkCheckedAt: { [Op.lt]: cutoff } as any },
      limit: INVALID_PURGE_BATCH
    } as any
  )
  if (count > 0) invalidateSitemapCache()
  return count
}

/** 资源总数巡检：share 表 count */
export async function totalStats(): Promise<number> {
  const ShareModel = seq.models.Share as any
  return ShareModel.count()
}
