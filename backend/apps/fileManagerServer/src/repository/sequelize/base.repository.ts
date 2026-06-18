import {
  normalizePaginationQuery,
  buildPaginationMeta
} from '@behind/common'
import { Op } from 'sequelize'
import { Model, ModelCtor } from 'sequelize-typescript'
import type { PageRequest, PageResult } from '../../types/pagination'
import {
  buildKeywordWhere,
  mergeOrder,
} from '../../types/pagination'

export type PaginationMeta = ReturnType<typeof buildPaginationMeta>

export type PaginatedResult<T> = {
  records: T[]
} & PaginationMeta

export interface PaginationParams {
  page?: number
  pageSize?: number
}

const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

export class BaseSequelizeRepository<T extends Model> {
  protected model: ModelCtor<T>

  constructor(model: ModelCtor<T>) {
    this.model = model
  }

  async paginate(
    options: {
      where?: any
      order?: any
      attributes?: any
      include?: any
    },
    params?: PaginationParams
  ): Promise<PaginatedResult<T>> {
    const { page, pageSize, offset } = this.normalizePage(params)

    const { count, rows } = await this.model.findAndCountAll({
      ...options,
      offset,
      limit: pageSize,
    })

    return {
      records: rows,
      ...this.buildMeta(count, page, pageSize)
    }
  }

  /**
   * 统一的分页查询方法，适配前端 useSearchTable 组件
   *
   * @param options.where 基础 WHERE 条件
   * @param options.defaultOrder 默认排序（当 descs/ascs 为空时使用）
   * @param options.searchFields 支持关键词搜索的字段（蛇形数据库列名）
   * @param req PageRequest（来自前端 useSearchTable）
   * @returns PageResult<T>（字段名与 useSearchTable 期望一致）
   */
  async pageQuery(
    options: {
      where?: Record<string, any>
      defaultOrder?: Array<[string, 'ASC' | 'DESC']>
      searchFields?: string[]
      attributes?: any
      include?: any
    },
    req: PageRequest,
  ): Promise<PageResult<T>> {
    const { page, pageSize, offset } = this.normalizePage({
      page: req.current,
      pageSize: req.size,
    })

    // 1) 合并 WHERE：基础条件 + 关键词搜索
    const keywordWhere = buildKeywordWhere(req.keyword, options.searchFields || [])
    const where = keywordWhere
      ? { ...(options.where || {}), ...keywordWhere }
      : options.where

    // 2) 合并 ORDER：descs/ascs 优先，否则用默认排序
    const order = mergeOrder(options.defaultOrder || [], req.descs, req.ascs)

    // 3) 执行查询
    const queryOpts: any = { where, offset, limit: pageSize }
    if (order.length > 0) queryOpts.order = order
    if (options.attributes) queryOpts.attributes = options.attributes
    if (options.include) queryOpts.include = options.include

    const { count, rows } = await this.model.findAndCountAll(queryOpts)

    return {
      records: rows as unknown as T[],
      total: count,
      size: pageSize,
      current: page,
      pages: Math.ceil(count / pageSize),
    }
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
      offset
    }
  }

  protected buildMeta(total: number, page: number, pageSize: number): PaginationMeta {
    return buildPaginationMeta(total, page, pageSize)
  }

  async count(options?: { where?: any }): Promise<number> {
    return this.model.count(options as any)
  }

  async findOneRaw(options?: { where?: any; order?: any; attributes?: any; raw?: boolean }): Promise<T | null> {
    return this.model.findOne(options as any)
  }
}
