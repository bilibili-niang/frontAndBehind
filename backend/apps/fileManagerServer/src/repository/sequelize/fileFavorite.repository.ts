import FileFavoriteModel from '../../schema/fileFavorite'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class FileFavoriteSequelizeRepository extends BaseSequelizeRepository<FileFavoriteModel> {
  constructor() {
    super(FileFavoriteModel)
  }

  async findAll(
    params?: PaginationParams,
    filters?: { type?: 'folder' | 'file' }
  ): Promise<PaginatedResult<FileFavoriteModel>> {
    const where: any = {}
    if (filters?.type) {
      where.type = filters.type
    }
    return this.paginate({
      where,
      order: [['sort_order', 'asc'], ['created_at', 'desc']]
    }, params)
  }

  async findPage(
    req: PageRequest,
    filters?: { type?: 'folder' | 'file' }
  ): Promise<PageResult<FileFavoriteModel>> {
    const where: any = {}
    if (filters?.type) where.type = filters.type
    return this.pageQuery(
      {
        where,
        defaultOrder: [['sort_order', 'ASC'], ['created_at', 'DESC']],
        searchFields: ['name', 'path'],
      },
      req,
    )
  }

  async findById(id: bigint): Promise<FileFavoriteModel | null> {
    return this.model.findByPk(id)
  }

  async create(data: {
    type: 'folder' | 'file'
    name: string
    path?: string | null
    query?: string | null
    icon?: string | null
    color?: string | null
    sortOrder?: number
  }): Promise<FileFavoriteModel> {
    return this.model.create({
      ...data,
      sortOrder: data.sortOrder ?? 0
    })
  }

  async update(
    id: bigint,
    data: Partial<{
      type?: 'folder' | 'file'
      name?: string
      path?: string | null
      query?: string | null
      icon?: string | null
      color?: string | null
      sortOrder?: number
    }>
  ): Promise<FileFavoriteModel> {
    await this.model.update(data, { where: { id } })
    const updated = await this.model.findByPk(id)
    if (!updated) throw new Error('FileFavorite not found')
    return updated
  }

  async deleteOne(id: bigint): Promise<void> {
    await this.model.destroy({ where: { id } })
  }
}

export const fileFavoriteSequelizeRepo = new FileFavoriteSequelizeRepository()
