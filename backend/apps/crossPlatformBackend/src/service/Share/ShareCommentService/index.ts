/**
 * ShareComment Service - 评论列表 / 创建 / 删除 + 同步 share.commentCount
 *
 * Story: 1-4-service-layer (Task 6)
 */

import { Op } from 'sequelize'
import ShareCommentRepository from '@/repository/ShareCommentRepository'
import ShareService from '../ShareService'
import { COMMENT_STATUS } from '@/config/shareEnums'
import { BusinessError } from '@behind/utils'

export default class ShareCommentService {
  private repo: ShareCommentRepository
  private shareService: ShareService

  constructor() {
    this.repo = new ShareCommentRepository()
    this.shareService = new ShareService()
  }

  /** 评论列表（分页） */
  async list(shareId: string, query: any) {
    return this.repo.pageQuery({
      where: { shareId, status: COMMENT_STATUS.NORMAL },
      defaultOrder: [['createdAt', 'DESC']]
    }, query)
  }

  /** 发表评论 */
  async create(userId: string, shareId: string, content: string, parentId?: string) {
    if (!content?.trim()) throw new BusinessError('评论内容不能为空', 400)
    if (content.length > 1000) throw new BusinessError('评论内容过长（≤1000字）', 400)

    const share = await this.shareService.detail.bind(this.shareService)
    // detail 会 +1 viewCount，这里直接查不增加浏览
    const shareRow = await this['shareService'].shareRepo?.findById(shareId)
    if (!shareRow) throw new BusinessError('分享不存在', 404)

    const comment = await this.repo.create({
      shareId,
      userId,
      content: content.trim(),
      parentId: parentId || null,
      status: COMMENT_STATUS.NORMAL
    } as any)

    await this.shareService.incCommentCount(shareId, 1)
    return comment
  }

  /** 删除评论（本人或 admin） */
  async delete(id: string, currentUserId: string, isAdmin: boolean) {
    const comment = await this.repo.findById(id)
    if (!comment) throw new BusinessError('评论不存在', 404)
    if ((comment as any).userId !== currentUserId && !isAdmin) {
      throw new BusinessError('无权操作', 403)
    }

    await this.repo.update(id, { status: COMMENT_STATUS.DELETED } as any)
    await this.shareService.incCommentCount((comment as any).shareId, -1)
    return { deleted: true }
  }
}

export const shareCommentService = new ShareCommentService()