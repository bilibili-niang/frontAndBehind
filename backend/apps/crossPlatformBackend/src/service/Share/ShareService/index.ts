/**
 * Share Service - 分享核心
 *
 * Story: 1-4-service-layer (Task 3)
 * 资源管理收敛为纯爬取管线（2026-08-27）：用户自主发布线下线，
 * 保留 列表 / 详情 / 后台状态管理；资源由 PanCrawl 爬取写入，链接健康由 ShareLinkCheckService 维护
 */

import ShareRepository from '@/repository/ShareRepository'
import { SHARE_STATUS, type ShareSourceType } from '@/config/shareEnums'
import { buildShareListWhere } from './query'
import { BusinessError } from '@behind/utils'
import seq from '@/config/db'

export default class ShareService {
  private shareRepo: ShareRepository

  constructor() {
    this.shareRepo = new ShareRepository()
  }

  /** 列表（分页 + 筛选；公开调用方由 Controller 固定来源和状态） */
  async list(query: {
    current?: number
    size?: number
    keyword?: string
    categoryId?: string
    platform?: string
    status?: number
    linkStatus?: number
    sourceType?: ShareSourceType
  }) {
    const where: any = buildShareListWhere(query)

    return this.shareRepo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where, order: [['createdAt', 'DESC']] }
    )
  }

  /** 后台详情（不增加浏览量，保留管理字段） */
  async adminDetail(id: string) {
    const share = await this.shareRepo.findById(id)
    if (!share) throw new BusinessError('分享不存在', 404)
    const data = share.toJSON() as any
    return {
      id: data.id,
      title: data.title,
      url: data.url,
      urlHash: data.urlHash,
      platform: data.platform,
      categoryId: data.categoryId,
      extractCode: data.extractCode,
      status: data.status,
      linkStatus: data.linkStatus,
      linkCheckedAt: data.linkCheckedAt,
      linkCheckReason: data.linkCheckReason,
      viewCount: data.viewCount,
      sourceType: data.sourceType,
      taskId: data.taskId,
      searchQuery: data.searchQuery,
      source: data.source,
      fileTree: data.fileTree,
      tmdbMeta: data.tmdbMeta,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt
    }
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

  /**
   * 后台批量上架/下架（管理端多选操作）
   * 仅允许 ONLINE/OFFLINE 互转；已删除行由 paranoid 条件自然排除，
   * 批量删除是破坏性动作，不开放（单条删除走既有 remove 接口）
   * @returns affected 实际更新行数
   */
  async adminBatchSetStatus(ids: string[], status: number) {
    if (!ids.length) throw new BusinessError('未选择任何记录', 400)
    if (status !== SHARE_STATUS.ONLINE && status !== SHARE_STATUS.OFFLINE) {
      throw new BusinessError('批量操作仅支持上架/下架', 400)
    }
    const affected = await this.shareRepo.updateWhere({ status }, { id: ids, deletedAt: null })
    return { affected }
  }
}

export const shareService = new ShareService()
