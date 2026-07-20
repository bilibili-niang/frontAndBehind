/**
 * ShareReport Service - 举报创建（触发阈值自动下架）+ 后台处理
 *
 * Story: 1-4-service-layer (Task 7)
 */

import ShareReportRepository from '@/repository/ShareReportRepository'
import ShareService from '../ShareService'
import ShareRepository from '@/repository/ShareRepository'
import { REPORT_REASONS, REPORT_STATUS, REPORT_THRESHOLD_AUTO_OFFLINE } from '@/config/shareEnums'
import { BusinessError } from '@behind/utils'

export default class ShareReportService {
  private repo: ShareReportRepository
  private shareRepo: ShareRepository
  private shareService: ShareService

  constructor() {
    this.repo = new ShareReportRepository()
    this.shareRepo = new ShareRepository()
    this.shareService = new ShareService()
  }

  /**
   * 创建举报（reportCount +1，达阈值自动下架）
   */
  async create(userId: string, shareId: string, reason: number, description?: string) {
    const validReasons = Object.values(REPORT_REASONS) as number[]
    if (!validReasons.includes(reason)) throw new BusinessError('举报原因无效', 400)

    const share = await this.shareRepo.findById(shareId)
    if (!share) throw new BusinessError('分享不存在', 404)

    await this.repo.create({
      shareId,
      userId,
      reason,
      description: description || null,
      status: REPORT_STATUS.PENDING
    } as any)

    await this.shareService.incReportCount(shareId)

    // 检查阈值，触发自动下架
    const updated = await this.shareRepo.findById(shareId)
    if (updated && (updated as any).reportCount >= REPORT_THRESHOLD_AUTO_OFFLINE) {
      await this.shareService.reportAutoOffline(shareId)
    }

    return { reported: true }
  }

  /** 待处理举报列表（后台） */
  async listPending(query: any) {
    return this.repo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where: { status: REPORT_STATUS.PENDING }, order: [['createdAt', 'ASC']] }
    )
  }

  /** 处理举报 */
  async handle(id: string, action: 'handled' | 'ignored') {
    const report = await this.repo.findById(id)
    if (!report) throw new BusinessError('举报记录不存在', 404)
    const status = action === 'handled' ? REPORT_STATUS.HANDLED : REPORT_STATUS.IGNORED
    return this.repo.update(id, { status } as any)
  }
}

export const shareReportService = new ShareReportService()