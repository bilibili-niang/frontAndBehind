/**
 * ShareTag Service - 分享标签
 *
 * Story: 1-4-service-layer (Task 2)
 */

import ShareTagRepository from '@/repository/ShareTagRepository'
import { BusinessError } from '@behind/utils'

export default class ShareTagService {
  private repo: ShareTagRepository

  constructor() {
    this.repo = new ShareTagRepository()
  }

  /** 全量标签列表 */
  async listAll() {
    return this.repo.findAll({
      order: [['useCount', 'DESC']]
    } as any)
  }

  /** 后台分页列表 */
  async listPaged(query: { current?: number; size?: number; keyword?: string }) {
    return this.repo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { order: [['useCount', 'DESC']] }
    )
  }

  /** 创建标签（admin） */
  async create(data: { name: string; slug: string }) {
    if (!data.name?.trim() || !data.slug?.trim()) {
      throw new BusinessError('名称和 slug 不能为空', 400)
    }
    return this.repo.create(data as any)
  }

  /** 更新标签（admin） */
  async update(id: string, data: Partial<{ name: string }>) {
    const tag = await this.repo.findById(id)
    if (!tag) throw new BusinessError('标签不存在', 404)
    return this.repo.update(id, data as any)
  }

  /** 删除标签（admin，软删） */
  async delete(id: string) {
    const tag = await this.repo.findById(id)
    if (!tag) throw new BusinessError('标签不存在', 404)
    return this.repo.deleteById(id)
  }

  /** 增加引用次数（被 ShareService 调用） */
  async incUseCount(tagId: string, delta: number) {
    const tag = await this.repo.findById(tagId)
    if (!tag) return
    const current = (tag as any).useCount || 0
    await this.repo.update(tagId, { useCount: Math.max(0, current + delta) } as any)
  }
}

export const shareTagService = new ShareTagService()