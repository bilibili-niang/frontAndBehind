import { BaseRepository } from './BaseRepository'
import { Sequelize } from 'sequelize'
import CronJob from '@/schema/cron/CronJob'

/**
 * 定时任务 Repository
 *
 * 在 BaseRepository 之上补充：原子自增统计、启停查询、执行状态流转
 */
export default class CronJobRepository extends BaseRepository<CronJob> {
  constructor() {
    super(CronJob)
  }

  /** 查询所有启用中的任务（调度器初始化用） */
  async findAllEnabled() {
    return this.model.findAll({ where: { enabled: true } as any })
  }

  /** 原子自增执行统计（避免内存快照计数在重启/并发后丢失） */
  async incrementStats(jobId: string, fields: { run?: boolean; success?: boolean; fail?: boolean }) {
    const patch: Record<string, any> = {}
    if (fields.run) patch.runCount = Sequelize.literal('runCount + 1')
    if (fields.success) patch.successCount = Sequelize.literal('successCount + 1')
    if (fields.fail) patch.failCount = Sequelize.literal('failCount + 1')
    if (Object.keys(patch).length === 0) return
    await this.model.update(patch, { where: { id: jobId } as any })
  }

  /** 更新任务执行后的状态与最近一次执行信息 */
  async updateRunResult(
    jobId: string,
    data: {
      status: string
      lastRunAt: Date
      lastRunStatus: string
      lastRunMessage: string
    }
  ) {
    await this.model.update(data, { where: { id: jobId } as any })
  }

  /** 更新下次执行时间 */
  async updateNextRunAt(jobId: string, nextRunAt: Date) {
    await this.model.update({ nextRunAt }, { where: { id: jobId } as any })
  }

  /** 更新任务状态 */
  async updateStatus(jobId: string, status: string) {
    await this.model.update({ status }, { where: { id: jobId } as any })
  }

  /** 按任务类型 + 名称查找（内置任务 seed 判重用） */
  async findByTypeAndName(type: string, name: string) {
    return this.model.findOne({ where: { type, name } as any })
  }

  /** 按任务类型查找最新一条（PanCrawlService 用于同步 lastRunAt） */
  async findByType(type: string) {
    return this.model.findOne({ where: { type } as any, order: [['updatedAt', 'DESC']] })
  }

  /** 重置全部僵死 running 状态为 idle（进程启动兜底：重启后 running 必为僵死），返回影响行数 */
  async resetRunning(): Promise<number> {
    const [affected] = await this.model.update({ status: 'idle' } as any, { where: { status: 'running' } as any })
    return affected || 0
  }

  /** 启用中且最近一次执行失败的任务（告警巡检用） */
  async listEnabledFailed(): Promise<CronJob[]> {
    return this.model.findAll({
      where: { enabled: true, lastRunStatus: 'failed' } as any,
      attributes: ['id', 'name', 'type', 'lastRunMessage']
    } as any)
  }
}
