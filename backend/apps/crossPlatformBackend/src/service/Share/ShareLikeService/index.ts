/**
 * ShareLike Service - 点赞 toggle + 同步 share.likeCount
 *
 * Story: 1-4-service-layer (Task 5)
 */

import ShareLikeRepository from '@/repository/ShareLikeRepository'
import ShareService from '../ShareService'

export default class ShareLikeService {
  private repo: ShareLikeRepository
  private shareService: ShareService

  constructor() {
    this.repo = new ShareLikeRepository()
    this.shareService = new ShareService()
  }

  /** 点赞 toggle（逻辑同 FavoriteService） */
  async toggle(userId: string, shareId: string) {
    const existing = await this.repo.findAll({
      where: { userId, shareId }
    } as any)

    if (existing.length > 0 && !(existing[0] as any).deletedAt) {
      await this.repo.deleteById((existing[0] as any).id)
      await this.shareService.incLikeCount(shareId, -1)
      return { liked: false }
    } else if (existing.length > 0 && (existing[0] as any).deletedAt) {
      await this.repo.update((existing[0] as any).id, { deletedAt: null } as any)
      await this.shareService.incLikeCount(shareId, 1)
      return { liked: true }
    } else {
      await this.repo.create({ userId, shareId } as any)
      await this.shareService.incLikeCount(shareId, 1)
      return { liked: true }
    }
  }

  async isLiked(userId: string, shareId: string): Promise<boolean> {
    const list = await this.repo.findAll({
      where: { userId, shareId, deletedAt: null }
    } as any)
    return list.length > 0
  }
}

export const shareLikeService = new ShareLikeService()