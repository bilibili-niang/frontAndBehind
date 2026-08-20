import { Op, fn, col } from 'sequelize'
import { BaseRepository } from './BaseRepository'
import RequestLog from '@/schema/requestLog'
import { PaginationResult } from '@/types/common'

// 重新导出 Sequelize 操作符，让测试通过 @/ 路径间接 import（避免 tsconfig paths 解析失败）
export { Op, fn, col } from 'sequelize'

/**
 * 筛选条件接口
 */
export interface RequestLogFilters {
  startDate?: Date
  endDate?: Date
  level?: string
  method?: string
  /** 路径模糊搜索（ILIKE）*/
  path?: string
  statusCodeMin?: number
  statusCodeMax?: number
  ip?: string
  userId?: string
}

/**
 * 统计结果（按 level 分组）
 */
export interface RequestLogLevelCount {
  level: string
  count: number
}

/**
 * RequestLog 数据访问层
 *
 * 全部使用 Sequelize ORM（model.findAll / findAndCountAll / count / destroy），
 * **禁止**使用 sequelize.query() 原始 SQL 或直接连接池
 *
 * 关联文档：.docs/06-24/request-log-design.md §3 + §5
 */
export class RequestLogRepository extends BaseRepository<RequestLog> {
  constructor() {
    super(RequestLog as any)
  }

  /**
   * 按时间范围查询
   * @param startDate 起始时间（含）
   * @param endDate 结束时间（含）
   * @param limit 返回上限（可选）
   */
  async findByDateRange(
    startDate: Date,
    endDate: Date,
    limit?: number
  ): Promise<RequestLog[]> {
    return await this.model.findAll({
      where: {
        createdAt: {
          [Op.between]: [startDate, endDate]
        }
      },
      order: [['createdAt', 'DESC']],
      limit
    })
  }

  /**
   * 多维筛选 + 分页
   * @param filters 9 个筛选条件（任意组合）
   * @param current 当前页
   * @param size 每页大小
   */
  async findByFilters(
    filters: RequestLogFilters,
    current: number,
    size: number
  ): Promise<PaginationResult<RequestLog>> {
    const where = this.buildWhere(filters)
    const offset = (current - 1) * size

    const { count, rows } = await this.model.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: size,
      offset
    })

    return {
      records: rows as RequestLog[],
      total: count,
      current,
      size,
      pages: Math.ceil(count / size)
    }
  }

  /**
   * 统计（按 level 分组）
   * @param startDate 起始时间
   * @param endDate 结束时间
   */
  async countByLevel(
    startDate: Date,
    endDate: Date
  ): Promise<RequestLogLevelCount[]> {
    const results = await this.model.findAll({
      attributes: [
        'level',
        [fn('COUNT', col('id')), 'count']
      ],
      where: {
        createdAt: {
          [Op.between]: [startDate, endDate]
        }
      },
      group: ['level'],
      raw: true
    })

    return (results as any[]).map((r) => ({
      level: r.level,
      count: Number(r.count)
    }))
  }

  /**
   * 清理旧的一半（分批 1000/批）
   *
   * 应用场景：定时任务检测到表 > 1GB 时调用
   * 找到 createdAt 中位时间戳，删除 < midTime 的所有记录
   *
   * @param midTime 中位时间戳
   * @returns 删除的总条数
   */
  async cleanOldHalf(midTime: Date): Promise<number> {
    const BATCH_SIZE = 1000
    let totalDeleted = 0

    // eslint-disable-next-line no-constant-condition -- 自旋到没有可删数据为止
    while (true) {
      const deleted = await this.model.destroy({
        where: {
          createdAt: {
            [Op.lt]: midTime
          }
        },
        limit: BATCH_SIZE
      })
      totalDeleted += deleted
      if (deleted < BATCH_SIZE) break
    }

    return totalDeleted
  }

  /**
   * 构建 where 条件（私有工具方法）
   */
  private buildWhere(filters: RequestLogFilters): Record<string, any> {
    const where: Record<string, any> = {}

    // 时间范围（3 种组合：between / gte / lte）
    if (filters.startDate && filters.endDate) {
      where.createdAt = { [Op.between]: [filters.startDate, filters.endDate] }
    } else if (filters.startDate) {
      where.createdAt = { [Op.gte]: filters.startDate }
    } else if (filters.endDate) {
      where.createdAt = { [Op.lte]: filters.endDate }
    }

    // 错误等级（精确匹配）
    if (filters.level) {
      where.level = filters.level
    }

    // HTTP 方法（精确匹配）
    if (filters.method) {
      where.method = filters.method
    }

    // 路径（ILIKE 模糊搜索，PostgreSQL 用 Op.iLike，MySQL 用 LIKE）
    if (filters.path) {
      // 使用 Op.like 兼容 MySQL（项目用 MySQL，参见 .env.development）
      where.path = { [Op.like]: `%${filters.path}%` }
    }

    // 状态码范围
    if (filters.statusCodeMin !== undefined || filters.statusCodeMax !== undefined) {
      where.statusCode = {}
      if (filters.statusCodeMin !== undefined) {
        where.statusCode[Op.gte] = filters.statusCodeMin
      }
      if (filters.statusCodeMax !== undefined) {
        where.statusCode[Op.lte] = filters.statusCodeMax
      }
    }

    // IP 精确
    if (filters.ip) {
      where.ip = filters.ip
    }

    // userId 精确
    if (filters.userId) {
      where.userId = filters.userId
    }

    return where
  }
}

/**
 * 单例导出
 */
export const requestLogRepository = new RequestLogRepository()
