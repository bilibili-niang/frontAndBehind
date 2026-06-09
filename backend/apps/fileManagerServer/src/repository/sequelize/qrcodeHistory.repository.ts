import QrcodeHistory from '../../schema/qrcodeHistory'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class QrcodeHistorySequelizeRepository extends BaseSequelizeRepository<QrcodeHistory> {
  constructor() {
    super(QrcodeHistory)
  }

  /**
   * 获取二维码历史记录（按创建时间降序）
   */
  async findAll(params?: PaginationParams): Promise<{
    records: QrcodeHistory[]
    total: number
    totalPages: number
    currentPage: number
  }> {
    return this.paginate({
      order: [['created_at', 'DESC']],
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<QrcodeHistory>> {
    return this.pageQuery(
      {
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['base_url', 'generated_url'],
      },
      req,
    )
  }

  /**
   * 创建一条历史记录
   */
  async createRecord(data: {
    base_url: string
    time_api_url?: string
    generated_url: string
    append_time: boolean
    qr_size: number
    error_correction_level: string
  }): Promise<QrcodeHistory> {
    return this.model.create({
      ...data,
      time_api_url: data.time_api_url || '',
    })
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

export const qrcodeHistorySequelizeRepo = new QrcodeHistorySequelizeRepository()
