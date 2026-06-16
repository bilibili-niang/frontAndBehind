/**
 * 通用 Sequelize Repository 基类
 * 提供分页查询和基础 CRUD 功能
 *
 * 参考实现：
 * - fileManagerServer/src/repository/sequelize/base.repository.ts（pageQuery 完整版）
 * - crossPlatformBackend/src/repository/BaseRepository.ts（基础 CRUD）
 */

import { Model, ModelCtor, FindOptions, type Order, type OrderItem } from 'sequelize'
import { Op } from 'sequelize'
import {
  normalizePaginationQuery,
  buildPaginationMeta,
} from './pagination'

// 导出分页类型（从 common-types）
export type { PageResult } from './common-types'
// PageRequest 在 common-types 中定义

export interface PaginationParams {
  page?: number
  pageSize?: number
}

export interface PageQueryOptions {
  /** 基础 WHERE 条件 */
  where?: Record<string, unknown>
  /** 默认排序（当 descs/ascs 为空时使用） */
  defaultOrder?: OrderItem[]
  /** 支持关键词搜索的字段（蛇形数据库列名） */
  searchFields?: string[]
  /** 排除的字段（如密码） */
  attributes?: any
  /** 关联查询 */
  include?: any
}

const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

/**
 * Sequelize Repository 基类
 * 所有业务 Repository 继承此类，获得统一的分页查询和 CRUD 能力
 */
export class BaseSequelizeRepository<T extends Model> {
  protected model!: ModelCtor<T>

  constructor(model: ModelCtor<T>) {
    this.model = model
  }

  /**
   * 基础分页查询
   * @param params 分页参数
   * @param findOptions 额外查询选项
   */
  async paginate(
    params: PaginationParams,
    findOptions?: FindOptions
  ): Promise<{ records: T[]; total: number; current: number; size: number; pages: number }> {
    const { page, pageSize, offset } = this.normalizePage(params)
    const { count, rows } = await this.model.findAndCountAll({
      ...findOptions,
      limit: pageSize,
      offset,
    })
    return {
      records: rows as unknown as T[],
      total: count,
      current: page,
      size: pageSize,
      pages: Math.ceil(count / pageSize),
    }
  }

  /**
   * 统一分页查询方法，适配前端 useSearchTable 组件
   *
   * 关键能力：
   * 1. 关键词搜索：keyword + searchFields
   * 2. 排序参数：descs/ascs
   * 3. 属性过滤：attributes
   * 4. 关联查询：include
   *
   * @param options 查询配置
   * @param req 来自前端 useSearchTable 的请求
   */
  async pageQuery(
    options: PageQueryOptions,
    req: {
      current?: number
      size?: number
      descs?: string
      ascs?: string
      keyword?: string
    }
  ): Promise<{ records: T[]; total: number; current: number; size: number; pages: number }> {
    const { page, pageSize, offset } = this.normalizePage({
      page: req.current,
      pageSize: req.size,
    })

    // 1) 合并 WHERE：基础条件 + 关键词搜索
    const where = this.buildKeywordWhere(req.keyword, options.searchFields || [], options.where)

    // 2) 合并 ORDER：descs/ascs 优先，否则用默认排序
    const order = this.mergeOrder(options.defaultOrder || [], req.descs, req.ascs)

    // 3) 执行查询
    const queryOpts: any = { where, offset, limit: pageSize }
    if (order.length > 0) queryOpts.order = order
    if (options.attributes) queryOpts.attributes = options.attributes
    if (options.include) queryOpts.include = options.include

    const { count, rows } = await this.model.findAndCountAll(queryOpts)

    return {
      records: rows as unknown as T[],
      total: count,
      current: page,
      size: pageSize,
      pages: Math.ceil(count / pageSize),
    }
  }

  /**
   * 根据 ID 查询
   */
  async findById(id: string): Promise<T | null> {
    return this.model.findByPk(id)
  }

  /**
   * 创建记录
   */
  async create(data: Partial<T>): Promise<T> {
    return this.model.create(data as any)
  }

  /**
   * 更新记录
   */
  async update(id: string, data: Partial<T>): Promise<number> {
    const [affectedCount] = await this.model.update(data as any, { where: { id } as any })
    return affectedCount
  }

  /**
   * 根据 ID 删除
   */
  async deleteById(id: string): Promise<number> {
    return this.model.destroy({ where: { id } as any })
  }

  protected normalizePage(params?: PaginationParams) {
    const { page, pageSize, offset } = normalizePaginationQuery(
      params?.page,
      params?.pageSize,
      DEFAULT_PAGE_SIZE
    )
    return {
      page,
      pageSize: Math.min(pageSize, MAX_PAGE_SIZE),
      offset,
    }
  }

  /**
   * 构建关键词搜索 WHERE 条件
   * @param keyword 搜索关键词
   * @param searchFields 搜索字段列表
   * @param baseWhere 基础条件
   */
  private buildKeywordWhere(
    keyword: string | undefined,
    searchFields: string[],
    baseWhere?: Record<string, unknown>
  ): Record<string, unknown> | undefined {
    if (!keyword || !keyword.trim() || searchFields.length === 0) {
      return baseWhere
    }
    const kw = keyword.trim()
    const keywordWhere = {
      [Op.or as symbol]: searchFields.map(f => ({
        [f]: { [Op.like as symbol]: `%${kw}%` },
      })),
    }
    return baseWhere ? { ...baseWhere, ...keywordWhere } : keywordWhere
  }

  /**
   * 合并排序条件
   * descs/ascs 字段为 snake_case 数据库列名
   */
  private mergeOrder(
    baseOrder: OrderItem[],
    descs?: string,
    ascs?: string
  ): OrderItem[] {
    const result: OrderItem[] = [...baseOrder]
    if (descs) {
      for (const field of descs.split(',').map(s => s.trim()).filter(Boolean)) {
        result.unshift([field, 'DESC'] as OrderItem)
      }
    }
    if (ascs) {
      for (const field of ascs.split(',').map(s => s.trim()).filter(Boolean)) {
        result.push([field, 'ASC'] as OrderItem)
      }
    }
    return result
  }
}
