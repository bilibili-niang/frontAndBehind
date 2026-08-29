/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import { Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import { SHARE_STATUS } from '@/config/shareEnums'
import { BusinessError } from '@behind/utils'
import seq from '@/config/db'
import { detailOnlyLogger } from '@/config/log4j'

export default class ShareService {
  private shareRepo: ShareRepository

  constructor() {
    this.shareRepo = new ShareRepository()
  }

  /** 列表（分页 + 筛选 + 搜索，固定仅爬取来源） */
  async list(query: {
    current?: number
    size?: number
    keyword?: string
    categoryId?: string
    platform?: string
    status?: number
  }) {
    const where: any = {
      status: query.status ?? SHARE_STATUS.ONLINE,
      sourceType: 'crawl'
    }
    if (query.categoryId) where.categoryId = query.categoryId
    if (query.platform) where.platform = query.platform

    if (query.keyword?.trim()) {
      where.title = { [Op.like]: `%${query.keyword.trim()}%` }
    }

    detailOnlyLogger.trace(`[ShareService.list] 查询条件: ${JSON.stringify(where)}`)

    return this.shareRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order: [['createdAt', 'DESC']] }
    )
  }

  /** 详情（viewCount +1 原子操作） */
  async detail(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    if ((share as any).status === SHARE_STATUS.DELETED) {
      throw new BusinessError('分享已被删除', 404)
    }

    // 原子 +1（避免并发覆盖）
    await seq.transaction(async transaction => {
      await (seq.models.Share as any).increment('viewCount', {
        by: 1,
        where: { id },
        transaction
      })
    })

    await share.reload()
    return share
  }

  /** 后台设置运营状态（强制下架/恢复，替代原用户编辑入口） */
  async adminSetStatus(id: string, status: number) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    return this.shareRepo.update(id, { status } as any)
  }
}

export const shareService = new ShareService()
