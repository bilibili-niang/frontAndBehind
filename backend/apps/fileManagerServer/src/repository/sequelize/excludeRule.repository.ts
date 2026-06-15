import IndexExcludeRule from '../../schema/indexExcludeRule'
import { BaseSequelizeRepository, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class ExcludeRuleSequelizeRepository extends BaseSequelizeRepository<IndexExcludeRule> {
  constructor() {
    super(IndexExcludeRule)
  }

  /**
   * 获取所有排除规则，按优先级降序、创建时间降序排列
   */
  async findAll(params?: PaginationParams): Promise<{
    records: IndexExcludeRule[];
    total: number;
    totalPages: number;
    currentPage: number
  }> {
    return this.paginate({
      order: [['priority', 'DESC'], ['created_at', 'DESC']],
    }, params)
  }

  /**
   * 分页查询排除规则列表（适配 useSearchTable）
   */
  async findPage(req: PageRequest): Promise<PageResult<IndexExcludeRule>> {
    return this.pageQuery(
      {
        defaultOrder: [['priority', 'DESC'], ['created_at', 'DESC']],
        searchFields: ['pattern', 'description'],
      },
      req,
    )
  }

  /**
   * 获取所有启用的排除规则
   */
  async findEnabled(): Promise<IndexExcludeRule[]> {
    return this.model.findAll({
      where: { is_enabled: true },
      order: [['priority', 'DESC'], ['created_at', 'DESC']],
    })
  }

  /**
   * 按 ID 查找
   */
  async findById(id: bigint): Promise<IndexExcludeRule | null> {
    return this.model.findByPk(id)
  }

  /**
   * 创建排除规则
   */
  async createRule(data: {
    rule_type?: 'directory' | 'path_pattern'
    pattern: string
    description?: string
    is_regex?: boolean
    is_enabled?: boolean
    priority?: number
  }): Promise<IndexExcludeRule> {
    return this.model.create({
      rule_type: data.rule_type ?? 'directory',
      pattern: data.pattern,
      description: data.description ?? '',
      is_regex: data.is_regex ?? false,
      is_enabled: data.is_enabled ?? true,
      priority: data.priority ?? 0,
    })
  }

  /**
   * 更新排除规则
   */
  async updateRule(id: bigint, data: {
    rule_type?: 'directory' | 'path_pattern'
    pattern?: string
    description?: string
    is_regex?: boolean
    is_enabled?: boolean
    priority?: number
  }): Promise<IndexExcludeRule> {
    await this.model.update(data, { where: { id } })
    const updated = await this.model.findByPk(id)
    if (!updated) throw new Error('ExcludeRule not found')
    return updated
  }

  /**
   * 删除排除规则
   */
  async deleteRule(id: bigint): Promise<number> {
    const deleted = await this.model.destroy({ where: { id } })
    return deleted
  }
}

export const excludeRuleSequelizeRepo = new ExcludeRuleSequelizeRepository()
