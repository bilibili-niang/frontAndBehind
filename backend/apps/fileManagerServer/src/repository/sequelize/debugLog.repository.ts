import DebugLog from '../../schema/debugLog'
import { BaseSequelizeRepository } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class DebugLogSequelizeRepository extends BaseSequelizeRepository<DebugLog> {
  constructor() {
    super(DebugLog)
  }

  /**
   * 添加调试日志
   */
  async createRecord(data: {
    component: string
    message: string
    data?: string | null
  }): Promise<DebugLog> {
    return this.model.create({
      component: data.component,
      message: data.message,
      data: data.data ?? null,
    })
  }

  /**
   * 查询调试日志（可选按 component 过滤）
   */
  async findAll(limit: number = 100, component?: string): Promise<DebugLog[]> {
    const where: any = {}
    if (component) where.component = component
    return this.model.findAll({
      where,
      order: [['created_at', 'DESC']],
      limit,
    })
  }

  async findPage(
    req: PageRequest,
    component?: string
  ): Promise<PageResult<DebugLog>> {
    const where: any = {}
    if (component) where.component = component
    return this.pageQuery(
      {
        where,
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['component', 'message'],
      },
      req,
    )
  }

  /**
   * 清空所有调试日志
   */
  async clearAll(): Promise<void> {
    await this.model.destroy({ where: {} })
  }
}

export const debugLogSequelizeRepo = new DebugLogSequelizeRepository()
