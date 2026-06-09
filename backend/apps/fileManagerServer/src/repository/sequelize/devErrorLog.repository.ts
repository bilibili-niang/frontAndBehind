import DevErrorLog from '../../schema/devErrorLog'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class DevErrorLogSequelizeRepository extends BaseSequelizeRepository<DevErrorLog> {
  constructor() {
    super(DevErrorLog)
  }

  /**
   * 添加开发错误日志
   */
  async createRecord(data: {
    url: string
    method: string
    request_params?: string | null
    request_body?: string | null
    response_status: number
    response_body?: string | null
    error_message?: string | null
  }): Promise<DevErrorLog> {
    return this.model.create({
      ...data,
      request_params: data.request_params ?? null,
      request_body: data.request_body ?? null,
      response_body: data.response_body ?? null,
      error_message: data.error_message ?? null,
    })
  }

  /**
   * 分页查询错误日志（按创建时间降序）
   */
  async findAll(params?: PaginationParams): Promise<{
    records: DevErrorLog[]
    total: number
    totalPages: number
    currentPage: number
  }> {
    return this.paginate({
      order: [['created_at', 'DESC']],
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<DevErrorLog>> {
    return this.pageQuery(
      {
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['url', 'method', 'error_message'],
      },
      req,
    )
  }

  /**
   * 清空所有错误日志
   */
  async clearAll(): Promise<void> {
    await this.model.destroy({ where: {} })
  }
}

export const devErrorLogSequelizeRepo = new DevErrorLogSequelizeRepository()
