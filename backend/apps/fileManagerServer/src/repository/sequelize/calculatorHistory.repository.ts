import CalculatorHistory from '../../schema/calculatorHistory'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class CalculatorHistorySequelizeRepository extends BaseSequelizeRepository<CalculatorHistory> {
  constructor() {
    super(CalculatorHistory)
  }

  /**
   * 获取计算器历史记录（按创建时间降序）
   */
  async findAll(params?: PaginationParams): Promise<{
    records: CalculatorHistory[]
    total: number
    totalPages: number
    currentPage: number
  }> {
    return this.paginate({
      order: [['created_at', 'DESC']],
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<CalculatorHistory>> {
    return this.pageQuery(
      {
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['expression', 'result'],
      },
      req,
    )
  }

  /**
   * 创建一条历史记录
   */
  async createRecord(data: { expression: string; result: string }): Promise<CalculatorHistory> {
    return this.model.create(data)
  }

  /**
   * 按 ID 删除
   */
  async deleteById(id: bigint): Promise<number> {
    const deleted = await this.model.destroy({ where: { id } })
    return deleted
  }

  /**
   * 清空所有历史记录
   */
  async clearAll(): Promise<void> {
    await this.model.destroy({ where: {} })
  }
}

export const calculatorHistorySequelizeRepo = new CalculatorHistorySequelizeRepository()
