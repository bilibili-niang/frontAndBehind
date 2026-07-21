/**
 * ShareCategory Service - 分享分类
 *
 * Story: 1-4-service-layer (Task 1)
 */

import ShareCategoryRepository from '@/repository/ShareCategoryRepository'
import { BusinessError } from '@behind/utils'

export default class ShareCategoryService {
  private repo: ShareCategoryRepository

  constructor() {
    this.repo = new ShareCategoryRepository()
  }

  /** 全量分类列表（C 端公开 + 后台管理共用） */
  async listAll() {
    return this.repo.findAll({
      order: [['order', 'ASC']]
    } as any)
  }

  /** 后台分页列表 */
  async listPaged(query: { current?: number; size?: number; keyword?: string }) {
    return this.repo.paginate(
      { current: query.current || 1, size: query.size || 20 },
      { order: [['order', 'ASC']] }
    )
  }

  /** 通过 slug 获取（URL 路由 /share/category/:slug） */
  async getBySlug(slug: string) {
    const list = await this.repo.findAll({ where: { slug } } as any)
    return list[0] || null
  }

  /** 创建分类（admin） */
  async create(data: { name: string; slug: string; icon: string; order?: number; description?: string }) {
    if (!data.name?.trim() || !data.slug?.trim()) {
      throw new BusinessError('名称和 slug 不能为空', 400)
    }
    return this.repo.create(data as any)
  }

  /** 更新分类（admin） */
  async update(id: string, data: Partial<{ name: string; icon: string; order: number; description: string }>) {
    const cat = await this.repo.findById(id)
    if (!cat) throw new BusinessError('分类不存在', 404)
    return this.repo.update(id, data as any)
  }

  /** 删除分类（admin，软删） */
  async delete(id: string) {
    const cat = await this.repo.findById(id)
    if (!cat) throw new BusinessError('分类不存在', 404)
    return this.repo.deleteById(id)
  }
}

export const shareCategoryService = new ShareCategoryService()