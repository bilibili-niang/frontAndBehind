import ApiDoc from '../../schema/apiDoc'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class ApiDocSequelizeRepository extends BaseSequelizeRepository<ApiDoc> {
  constructor() {
    super(ApiDoc)
  }

  /**
   * 获取所有 API 文档（按更新时间降序）
   */
  async findAll(params?: PaginationParams): Promise<{
    records: ApiDoc[]
    total: number
    totalPages: number
    currentPage: number
  }> {
    return this.paginate({
      order: [['updated_at', 'DESC']],
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<ApiDoc>> {
    return this.pageQuery(
      {
        defaultOrder: [['updated_at', 'DESC']],
        searchFields: ['name', 'source_file'],
      },
      req,
    )
  }

  /**
   * 按 ID 查询
   */
  async findById(id: bigint): Promise<ApiDoc | null> {
    return this.model.findByPk(id)
  }

  /**
   * 创建文档
   */
  async createRecord(data: {
    name: string
    source_file?: string
    openapi_data: string
  }): Promise<ApiDoc> {
    return this.model.create({
      name: data.name,
      source_file: data.source_file || '',
      openapi_data: data.openapi_data,
    })
  }

  /**
   * 更新文档
   */
  async updateById(id: bigint, data: {
    name?: string
    source_file?: string
    openapi_data?: string
  }): Promise<ApiDoc> {
    await this.model.update(data, { where: { id } })
    const updated = await this.model.findByPk(id)
    if (!updated) throw new Error('ApiDoc not found')
    return updated
  }

  /**
   * 按 ID 删除
   */
  async deleteById(id: bigint): Promise<number> {
    const deleted = await this.model.destroy({ where: { id } })
    return deleted
  }
}

export const apiDocSequelizeRepo = new ApiDocSequelizeRepository()
