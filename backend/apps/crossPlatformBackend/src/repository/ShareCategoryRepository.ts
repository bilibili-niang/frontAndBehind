/**
 * ShareCategory Repository
 *
 * Story: 1-3-repository-layer (Task 1)
 * 仅通用 CRUD，业务方法留 ShareCategoryService
 */

import { BaseRepository } from './BaseRepository'
import { FindOptions } from 'sequelize'
import ShareCategory from '@/schema/share/ShareCategory'

export default class ShareCategoryRepository extends BaseRepository<ShareCategory> {
  constructor() {
    super(ShareCategory)
  }

  /** 扩展方法：findAll（透传 model.findAll） */
  findAll(options?: FindOptions): Promise<ShareCategory[]> {
    return this.model.findAll(options)
  }

  /** 按 where 查单条（service 下沉用：导入分类存在性校验） */
  async findOneWhere(where: Record<string, any>): Promise<ShareCategory | null> {
    return this.model.findOne({ where } as any)
  }
}