import { ResumeTemplate } from '@/schema'
import { BaseRepository } from './BaseRepository'

/**
 * ResumeTemplate Repository
 * 负责简历模板的数据访问
 */
export class ResumeTemplateRepository extends BaseRepository<ResumeTemplate> {
  constructor() {
    super(ResumeTemplate)
  }

  /**
   * 按名称查询（用于唯一性校验）
   */
  async findByName(name: string): Promise<ResumeTemplate | null> {
    return await this.model.findOne({ where: { name } })
  }

  /**
   * 仅返回启用中的模板列表（前端选择器用）
   */
  async findActive(): Promise<ResumeTemplate[]> {
    return await this.model.findAll({
      where: { isActive: 1 },
      order: [['createdAt', 'DESC']]
    })
  }

  /**
   * 删除模板（软删）
   */
  async delete(id: string): Promise<number> {
    return await this.deleteById(id)
  }
}

export const resumeTemplateRepository = new ResumeTemplateRepository()