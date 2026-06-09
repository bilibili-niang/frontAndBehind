import FileAccessHistoryModel from '../../schema/fileAccessHistory'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'
import { literal, fn, col } from 'sequelize'
import type { PageRequest, PageResult } from '../../types/pagination'

export class FileAccessHistorySequelizeRepository extends BaseSequelizeRepository<FileAccessHistoryModel> {
  constructor() {
    super(FileAccessHistoryModel)
  }

  async findMany(
    params?: PaginationParams,
    filters?: { accessType?: 'open' | 'preview' | 'edit' }
  ): Promise<PaginatedResult<FileAccessHistoryModel>> {
    const where: any = {}
    if (filters?.accessType) {
      where.accessType = filters.accessType
    }
    return this.paginate({
      where,
      order: [['accessedAt', 'desc']]
    }, params)
  }

  async findPage(
    req: PageRequest,
    filters?: { accessType?: 'open' | 'preview' | 'edit' }
  ): Promise<PageResult<FileAccessHistoryModel>> {
    const where: any = {}
    if (filters?.accessType) where.accessType = filters.accessType
    return this.pageQuery(
      {
        where,
        defaultOrder: [['accessedAt', 'DESC']],
        searchFields: ['path', 'name'],
      },
      req,
    )
  }

  async create(data: {
    fileId?: bigint | null
    path: string
    name: string
    accessType: 'open' | 'preview' | 'edit'
  }): Promise<FileAccessHistoryModel> {
    return this.model.create(data)
  }

  async deleteOne(id: bigint): Promise<void> {
    await this.model.destroy({ where: { id } })
  }

  async clearAll(): Promise<{ count: number }> {
    const count = await this.model.destroy({ where: {} })
    return { count }
  }

  async getStats(): Promise<{
    total: number
    byType: Record<string, number>
    lastAccessedAt: Date | null
  }> {
    const total = await this.model.count()
    
    const byTypeResult = await this.model.findAll({
      attributes: ['accessType', [fn('COUNT', col('id')), 'count']],
      group: ['accessType'],
      raw: true
    }) as any[]

    const byType: Record<string, number> = {}
    byTypeResult.forEach((item: any) => {
      byType[item.accessType] = Number(item.count)
    })

    const lastAccess = await this.model.findOne({
      order: [['accessedAt', 'desc']],
      attributes: ['accessedAt']
    })

    return {
      total,
      byType,
      lastAccessedAt: lastAccess?.accessedAt ?? null
    }
  }
}

export const fileAccessHistorySequelizeRepo = new FileAccessHistorySequelizeRepository()
