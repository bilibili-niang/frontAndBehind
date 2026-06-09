/**
 * useSearchTable 统一分页请求参数
 * 对应前端 useSearchTable → fetchData 发出的请求参数
 */
export interface PageRequest {
  /** 当前页码，从 1 开始 */
  current?: number
  /** 每页条数，默认 20 */
  size?: number
  /** 降序排序字段（snake_case 列名） */
  descs?: string
  /** 升序排序字段（snake_case 列名） */
  ascs?: string
  /** 通用搜索关键词 */
  keyword?: string
}

/**
 * useSearchTable 统一分页响应结果
 * 前端 useSearchTable 期望 data 字段为此结构
 */
export interface PageResult<T> {
  records: T[]
  total: number
  size: number
  current: number
  pages: number
}

// ─── 辅助函数 ────────────────────────────────────────────

import type { PaginationParams, PaginatedResult } from '../repository/sequelize/base.repository'

const DEFAULT_PAGE_SIZE = 20

/**
 * 将 PageRequest 转为 repository 层的 PaginationParams
 */
export function toPaginationParams(req: PageRequest): PaginationParams {
  return {
    page: req.current || 1,
    pageSize: req.size || DEFAULT_PAGE_SIZE,
  }
}

/**
 * 将 PaginatedResult 转为 useSearchTable 需要的 PageResult
 */
export function toPageResult<T>(result: PaginatedResult<T>): PageResult<T> {
  return {
    records: result.records,
    total: result.total,
    size: result.pageSize,
    current: result.currentPage,
    pages: result.totalPages,
  }
}

// ─── Sequelize 查询构建 ──────────────────────────────────

import { Op, type Order, type OrderItem } from 'sequelize'

/**
 * 从 keyword 和搜索字段列表构建 Sequelize LIKE WHERE 条件
 * 返回 undefined 表示无需额外条件
 */
export function buildKeywordWhere(
  keyword: string | undefined,
  searchFields: string[],
): Record<string, any> | undefined {
  if (!keyword || !keyword.trim() || searchFields.length === 0) return undefined
  const kw = keyword.trim()
  return {
    [Op.or as symbol]: searchFields.map(f => ({ [f]: { [Op.like as symbol]: `%${kw}%` } })),
  }
}

/**
 * 将 useSearchTable 排序参数合并到 Sequelize Order 数组
 * descs/ascs 字段为 snake_case 数据库列名
 */
export function mergeOrder(
  baseOrder: OrderItem[],
  descs?: string,
  ascs?: string,
): OrderItem[] {
  const result = [...baseOrder]
  // descs/ascs 可能为逗号分隔的多个字段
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
