/**
 * ShareFavorite Service - 收藏 toggle + 同步 share.favoriteCount
 *
 * Story: 1-4-service-layer (Task 4)
 */

import { Op } from 'sequelize'
import ShareFavoriteRepository from '@/repository/ShareFavoriteRepository'
import ShareService from '../ShareService'
import { BusinessError } from '@behind/utils'

export default class ShareFavoriteService {
  private repo: ShareFavoriteRepository
  private shareService: ShareService

  constructor() {
    this.repo = new ShareFavoriteRepository()
    this.shareService = new ShareService()
  }

  /** 收藏 toggle：已收藏则软删取消 + favoriteCount -1；未收藏则创建 + favoriteCount +1 */
  async toggle(userId: string, shareId: string) {
    // 查找是否已收藏（含已软删）
    const existing = await this.repo.findAll({
      where: { userId, shareId }
    } as any)

    if (existing.length > 0 && !(existing[0] as any).deletedAt) {
      // 已收藏 → 软删取消
      await this.repo.deleteById((existing[0] as any).id)
      await this.shareService.incFavoriteCount(shareId, -1)
      return { favorited: false }
    } else if (existing.length > 0 && (existing[0] as any).deletedAt) {
      // 软删的记录 → 恢复
      await this.repo.update((existing[0] as any).id, { deletedAt: null } as any)
      await this.shareService.incFavoriteCount(shareId, 1)
      return { favorited: true }
    } else {
      // 未收藏 → 创建
      await this.repo.create({ userId, shareId } as any)
      await this.shareService.incFavoriteCount(shareId, 1)
      return { favorited: true }
    }
  }

  /** 我的收藏列表 */
  async myFavorite(userId: string, query: any) {
    return this.repo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { where: { userId }, order: [['createdAt', 'DESC']] }
    )
  }

  /** 检查是否已收藏 */
  async isFavorited(userId: string, shareId: string): Promise<boolean> {
    const list = await this.repo.findAll({
      where: { userId, shareId, deletedAt: null }
    } as any)
    return list.length > 0
  }
}

export const shareFavoriteService = new ShareFavoriteService()