/**
 * 通用类型定义
 * 存放项目中多处使用的通用类型
 */

/**
 * 分页查询参数（必填字段）
 */
export interface PaginationOptions {
  /** 当前页码 */
  current: number
  /** 每页大小 */
  size: number
}

/**
 * 分页查询参数（可选字段，含兼容字段）
 * 与 fileManagerServer/src/types/pagination.ts 的 PageRequest 对齐
 */
export interface PaginationQuery {
  /** 当前页码 */
  current?: number
  /** 每页大小 */
  size?: number
  /** 页码（兼容字段） */
  page?: number
  /** 降序字段（snake_case 数据库列名） */
  descs?: string
  /** 升序字段（snake_case 数据库列名） */
  ascs?: string
  /** 关键词搜索 */
  keyword?: string
}

/**
 * 分页响应结果（useSearchTable 格式）
 * 对齐 fileManagerServer/src/types/pagination.ts 的 PageResult<T>
 * 不含 countId/maxLimit/optimizeCountSql 等胖字段
 */
export interface PageResult<T = unknown> {
  /** 数据列表 */
  records: T[]
  /** 总记录数 */
  total: number
  /** 当前页码 */
  current: number
  /** 每页大小 */
  size: number
  /** 总页数 */
  pages: number
}

/**
 * 通用操作结果
 */
export interface OperationResult<T = unknown> {
  /** 是否成功 */
  success: boolean
  /** 数据 */
  data: T
  /** 消息 */
  message?: string
}

/**
 * ID 参数
 */
export interface IdParam {
  id: string
}

/**
 * 批量 ID 参数
 */
export interface BatchIdsParam {
  ids: string[]
}

/**
 * 时间范围查询
 */
export interface DateRangeQuery {
  /** 开始时间 */
  startTime?: string
  /** 结束时间 */
  endTime?: string
}

/**
 * 排序字段
 */
export interface SortField {
  /** 字段名 */
  field: string
  /** 排序方向 */
  order: 'asc' | 'desc'
}

/**
 * 状态枚举
 */
export enum Status {
  DISABLED = 0,
  ENABLED = 1,
}
