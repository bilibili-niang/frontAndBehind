/**
 * 失效自动软删节点（业务方法节点，2026-10-22 拆分自 shareMaintain 整节点）：
 * 单一逻辑 = 失效（linkStatus=2）持续超阈值的资源入回收站（可恢复）；
 * 单批上限与阈值常量口径与 ShareMaintainJob 一致。输出 { count, days }。
 */
import type { NodeExecutor } from '../types'
import { Op } from 'sequelize'
import seq from '@/config/db'
import { LINK_STATUS } from '@/config/shareEnums'
import { invalidateSitemapCache } from '@/controller/Share/SeoSitemapController'
import { INVALID_PURGE_BATCH } from '@/cron/jobs/shareMaintain.job'

export const shareInvalidPurgeNode: NodeExecutor = {
  type: 'shareInvalidPurge',
  name: '失效自动软删',
  icon: 'DeleteRowOutlined',
  group: 'business',
  outputHint: '{ count, days }',
  configSchema: [{ key: 'days', label: '失效持续天数阈值', type: 'number', defaultValue: 14 }],
  async run(ctx) {
    const days = Math.min(180, Math.max(3, Math.floor(Number(ctx.config.days) || 14)))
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
    return { count, days }
  }
}
