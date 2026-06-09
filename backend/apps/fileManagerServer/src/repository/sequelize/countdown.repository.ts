import Countdown from '../../schema/countdown'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class CountdownSequelizeRepository extends BaseSequelizeRepository<Countdown> {
  constructor() {
    super(Countdown)
  }

  /**
   * 获取所有倒计时（按创建时间降序）
   */
  async findAll(params?: PaginationParams): Promise<{
    records: Countdown[]
    total: number
    totalPages: number
    currentPage: number
  }> {
    return this.paginate({
      order: [['created_at', 'DESC']],
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<Countdown>> {
    return this.pageQuery(
      {
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['title'],
      },
      req,
    )
  }

  /**
   * 创建倒计时
   */
  async createRecord(data: {
    title: string
    date?: string | null
    time?: string | null
    repeat?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
  }): Promise<Countdown> {
    return this.model.create({
      ...data,
      date: data.date ?? null,
      time: data.time ?? null,
      repeat: data.repeat ?? 'none',
    })
  }

  /**
   * 按 ID 更新
   */
  async updateById(id: bigint, data: Partial<{
    title?: string
    date?: string | null
    time?: string | null
    repeat?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
  }>): Promise<Countdown> {
    await this.model.update(data, { where: { id } })
    const updated = await this.model.findByPk(id)
    if (!updated) throw new Error('Countdown not found')
    return updated
  }

  /**
   * 按 ID 删除
   */
  async deleteById(id: bigint): Promise<number> {
    const deleted = await this.model.destroy({ where: { id } })
    return deleted
  }

  /**
   * 清空所有记录
   */
  async clearAll(): Promise<void> {
    await this.model.destroy({ where: {} })
  }
}

export const countdownSequelizeRepo = new CountdownSequelizeRepository()
