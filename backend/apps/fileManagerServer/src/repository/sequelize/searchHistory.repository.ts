import { Op } from 'sequelize'
import SearchHistoryModel from '../../schema/searchHistory'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export interface CreateSearchHistoryInput {
  query: string
  searchType: string
  resultCount?: number
}

export class SearchHistorySequelizeRepository extends BaseSequelizeRepository<SearchHistoryModel> {
  constructor() {
    super(SearchHistoryModel)
  }

  async save(data: CreateSearchHistoryInput): Promise<SearchHistoryModel> {
    const [instance, created] = await this.model.findOrCreate({
      where: { query: data.query, search_type: data.searchType },
      defaults: {
        query: data.query,
        search_type: data.searchType,
        result_count: data.resultCount ?? 0,
        search_count: 1
      }
    })
    if (!created) {
      await instance.increment('search_count')
      await instance.update({ result_count: data.resultCount ?? 0 })
    }
    return instance
  }

  async findMany(params?: PaginationParams): Promise<PaginatedResult<SearchHistoryModel>> {
    return this.paginate({
      order: [['created_at', 'desc']]
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<SearchHistoryModel>> {
    return this.pageQuery(
      {
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['query', 'search_type'],
      },
      req,
    )
  }

  async deleteOne(id: bigint): Promise<void> {
    await this.model.destroy({ where: { id } })
  }

  async clearAll(): Promise<number> {
    return this.model.destroy({ where: {} })
  }

  async suggest(keyword: string, limit: number = 10): Promise<SearchHistoryModel[]> {
    return this.model.findAll({
      where: {
        query: { [Op.like]: `%${keyword}%` }
      },
      order: [['search_count', 'desc']],
      limit
    })
  }
}

export const searchHistorySequelizeRepo = new SearchHistorySequelizeRepository()
