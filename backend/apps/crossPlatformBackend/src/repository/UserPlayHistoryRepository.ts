/**
 * UserPlayHistory Repository（2026-11-19 分页统一治理）
 *
 * 承接 PlayHistoryService 原直连 Model 手写 findAndCountAll 分页，改 BaseRepository
 * 并行分页。查询口径与原实现一致（userId 圈数据、updatedAt 降序）。
 */
import UserPlayHistory from '@/schema/user/UserPlayHistory'
import { BaseRepository } from './BaseRepository'
import type { PaginationOptions, PaginationResult } from '@/types/common'

export default class UserPlayHistoryRepository extends BaseRepository<UserPlayHistory> {
  constructor() {
    super(UserPlayHistory)
  }

  /** 历史页分页列表（userId 圈数据，updatedAt 降序；并行分页） */
  async pageByUser(userId: string, params: PaginationOptions): Promise<PaginationResult<UserPlayHistory>> {
    const where = { userId } as any
    const findOptions = {
      where,
      order: [['updatedAt', 'DESC']],
      limit: params.size,
      offset: (params.current - 1) * params.size
    } as any
    const [rows, count] = await Promise.all([this.findAll(findOptions), this.count(where)])
    return { records: rows, total: count, current: params.current, size: params.size, pages: Math.ceil(count / params.size) }
  }
}
