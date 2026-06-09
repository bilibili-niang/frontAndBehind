import MockRoute from '../../schema/mockRoute'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class MockRouteSequelizeRepository extends BaseSequelizeRepository<MockRoute> {
  constructor() {
    super(MockRoute)
  }

  /**
   * 获取所有 Mock 路由（按创建时间降序）
   */
  async findAll(params?: PaginationParams): Promise<{
    records: MockRoute[]
    total: number
    totalPages: number
    currentPage: number
  }> {
    return this.paginate({
      order: [['created_at', 'DESC']],
    }, params)
  }

  async findPage(req: PageRequest): Promise<PageResult<MockRoute>> {
    return this.pageQuery(
      {
        defaultOrder: [['created_at', 'DESC']],
        searchFields: ['method', 'path'],
      },
      req,
    )
  }

  /**
   * 按 method + path 查询（UPSERT 场景）
   */
  async findByMethodAndPath(method: string, path: string): Promise<MockRoute | null> {
    return this.model.findOne({ where: { method, path } })
  }

  /**
   * 创建或更新 Mock 路由（UPSERT）
   */
  async upsertRecord(method: string, path: string, response: string): Promise<MockRoute> {
    const [instance] = await this.model.upsert({
      method,
      path,
      response,
    }, { where: { method, path } } as any)
    return instance
  }

  /**
   * 按 method + path 删除
   */
  async deleteByMethodAndPath(method: string, path: string): Promise<number> {
    const deleted = await this.model.destroy({ where: { method, path } })
    return deleted
  }
}

export const mockRouteSequelizeRepo = new MockRouteSequelizeRepository()
