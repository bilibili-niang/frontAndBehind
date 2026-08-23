import { Op } from 'sequelize'
import { ResumeVersion } from '@/schema'
import { BaseRepository } from './BaseRepository'

export class ResumeVersionRepository extends BaseRepository<ResumeVersion> {
  constructor() {
    super(ResumeVersion)
  }

  async findByResumeId(resumeId: string): Promise<ResumeVersion[]> {
    return await this.model.findAll({
      where: { resumeId },
      order: [['version', 'DESC']]
    })
  }

  async findLatestVersion(resumeId: string): Promise<number> {
    const latest = await this.model.findOne({
      where: { resumeId },
      order: [['version', 'DESC']],
      attributes: ['version']
    })
    return latest ? Number((latest as any).version) : 0
  }

  /** 物理删除某 resume 最早的多余版本（保留 N 条最新） */
  async trimToLatest(resumeId: string, keep: number): Promise<number> {
    const all = await this.model.findAll({
      where: { resumeId },
      order: [['version', 'DESC']],
      attributes: ['id']
    })
    if (all.length <= keep) return 0
    const toDelete = all.slice(keep).map((r: any) => r.id)
    return await this.model.destroy({ where: { id: { [Op.in]: toDelete } } })
  }

  /**
   * 创建记录（支持事务）
   */
  async create(data: any, options?: { transaction?: any }): Promise<ResumeVersion> {
    return await this.model.create(data, options)
  }
}

export const resumeVersionRepository = new ResumeVersionRepository()