/**
 * ResumeTemplate Service
 *
 * Story: ENG-101
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.1
 *
 * 业务规则：
 *   - 模板名全局唯一；create 前查重
 *   - 删除用 paranoid 软删，不物理删除
 *   - 列表默认按 createdAt DESC
 */

import { resumeTemplateRepository } from '@/repository/ResumeTemplateRepository'
import { BusinessError } from '@behind/utils'

export interface CreateResumeTemplateInput {
  name: string
  layout?: Record<string, unknown>
  thumbnail?: string
  description?: string
}

export interface UpdateResumeTemplateInput {
  name?: string
  layout?: Record<string, unknown>
  thumbnail?: string
  description?: string
  isActive?: number
}

export default class ResumeTemplateService {
  /**
   * 列表（分页；默认仅返回启用中的，admin 可查全部）
   */
  async list(query: { current?: number; size?: number; includeDisabled?: boolean }) {
    const current = query.current || 1
    const size = query.size || 20
    const where: Record<string, unknown> = {}
    if (!query.includeDisabled) where.isActive = 1

    return resumeTemplateRepository.paginate(
      { current, size },
      { where, order: [['createdAt', 'DESC']] }
    )
  }

  /** 详情 */
  async detail(id: string) {
    const tpl = await resumeTemplateRepository.findById(id)
    if (!tpl) throw new BusinessError('模板不存在', 404)
    return tpl
  }

  /** 创建 */
  async create(operatorId: string, data: CreateResumeTemplateInput) {
    if (!data.name?.trim()) throw new BusinessError('模板名不能为空', 400)
    const existing = await resumeTemplateRepository.findByName(data.name.trim())
    if (existing) throw new BusinessError('模板名已存在', 409)
    return resumeTemplateRepository.create({
      name: data.name.trim(),
      layout: data.layout || null,
      thumbnail: data.thumbnail || null,
      description: data.description || null,
      isActive: 1,
      createdBy: operatorId
    } as any)
  }

  /** 更新 */
  async update(id: string, data: UpdateResumeTemplateInput) {
    const tpl = await resumeTemplateRepository.findById(id)
    if (!tpl) throw new BusinessError('模板不存在', 404)

    // 改名需再次查重
    if (data.name && data.name.trim() !== (tpl as any).name) {
      const dup = await resumeTemplateRepository.findByName(data.name.trim())
      if (dup) throw new BusinessError('模板名已存在', 409)
    }

    const updateData: Record<string, unknown> = {}
    if (data.name !== undefined) updateData.name = data.name.trim()
    if (data.layout !== undefined) updateData.layout = data.layout
    if (data.thumbnail !== undefined) updateData.thumbnail = data.thumbnail
    if (data.description !== undefined) updateData.description = data.description
    if (data.isActive !== undefined) updateData.isActive = data.isActive

    return resumeTemplateRepository.update(id, updateData as any)
  }

  /** 删除（软删） */
  async remove(id: string) {
    const tpl = await resumeTemplateRepository.findById(id)
    if (!tpl) throw new BusinessError('模板不存在', 404)
    return resumeTemplateRepository.delete(id)
  }
}

export const resumeTemplateService = new ResumeTemplateService()