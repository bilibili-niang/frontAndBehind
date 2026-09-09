/**
 * Share Repository
 *
 * Story: 1-3-repository-layer (Task 3)
 * 业务方法（搜刮 / 计数维护 / 自动下架）留 ShareService
 */

import { Op } from 'sequelize'
import { BaseRepository } from './BaseRepository'
import Share from '@/schema/share/Share'
import { SHARE_STATUS } from '@/config/shareEnums'

export default class ShareRepository extends BaseRepository<Share> {
  constructor() {
    super(Share)
  }

  /** 按 where 查单条（service 下沉用：urlHash 预检查 / 分类校验等） */
  async findOneWhere(where: Record<string, any>): Promise<Share | null> {
    return this.model.findOne({ where } as any)
  }

  /** 按 where 更新（service 下沉用：tmdbMeta 快照写 / 定向修数），返回影响行数 */
  async updateWhere(data: Record<string, any>, where: Record<string, any>): Promise<number> {
    const [affected] = await this.model.update(data, { where } as any)
    return affected || 0
  }

  /** 查待 TMDB 富化的行（tmdbMeta 为空，最新优先；批量富化扫表用） */
  async findNeedEnrichMeta(limit: number): Promise<Share[]> {
    return this.model.findAll({ where: { tmdbMeta: null } as any, limit, order: [['createdAt', 'DESC']] } as any)
  }

  /** 按 ID 集合查未软删行（管理端多选批量富化用） */
  async findWhereIn(ids: string[]): Promise<Share[]> {
    return this.model.findAll({ where: { id: ids, deletedAt: null } as any })
  }

  /** C 端落地页统计：上架总数 / 覆盖平台数 / 已匹配影视条目数（paranoid 自动滤软删） */
  async stats(): Promise<{ totalShares: number; platformCount: number; movieCount: number }> {
    const where = { status: SHARE_STATUS.ONLINE }
    const [totalShares, platformCount, movieCount] = await Promise.all([
      this.model.count({ where } as any),
      this.model.count({ where, distinct: true, col: 'platform' } as any),
      this.model.count({ where: { ...where, tmdbMeta: { [Op.not]: null } } } as any)
    ])
    return { totalShares, platformCount, movieCount }
  }
}
