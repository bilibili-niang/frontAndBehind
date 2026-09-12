import { Op, Sequelize } from 'sequelize'
import { BaseRepository } from './BaseRepository'
import PanCrawlTask from '@/schema/panCrawl/PanCrawlTask'

export default class PanCrawlTaskRepository extends BaseRepository<PanCrawlTask> {
  constructor() {
    super(PanCrawlTask)
  }

  /** 只取任务 status（runTask 热循环的状态探针：外部终止检测，尽量轻） */
  async findStatusById(id: string): Promise<string | null> {
    const row = await this.model.findByPk(id, { attributes: ['status'] } as any)
    return row ? (row as any).status : null
  }

  /** 最近 N 天所有任务（auto + manual）的 keywords JSON 数组（冷却期过滤数据源）
   *  时间比较用 DB 侧 NOW()：Sequelize 序列化 JS Date 存在时区错位（实测偏 8h），
   *  传 Date 字面比较会把 N 天窗口偏移成 N 天±8h
   *  修复：manual 用过的关键词也应冷却，避免同一关键词被反复搜索 */
  async findRecentAutoKeywords(days: number): Promise<string[]> {
    const rows = (await this.model.findAll({
      where: {
        deletedAt: null,
        createdAt: { [Op.gte]: Sequelize.literal(`NOW() - INTERVAL ${Math.max(0, Math.floor(days))} DAY`) }
      } as any,
      attributes: ['keywords'],
      raw: true
    } as any)) as Array<{ keywords: string | null }>
    const out: string[] = []
    for (const row of rows) {
      if (!row.keywords) continue
      try {
        const list = JSON.parse(row.keywords)
        if (Array.isArray(list)) for (const k of list) if (typeof k === 'string' && k.trim()) out.push(k.trim())
      } catch {
        // 跳过非法 JSON
      }
    }
    return out
  }

  /** 超时无进度的 pending/running 任务（僵尸清理查询；分钟阈值同样走 DB 侧 NOW() 防时区错位） */
  async findStaleTasks(staleMinutes: number): Promise<PanCrawlTask[]> {
    return this.model.findAll({
      where: {
        status: { [Op.in]: ['pending', 'running'] },
        updatedAt: { [Op.lt]: Sequelize.literal(`NOW() - INTERVAL ${Math.max(0, Math.floor(staleMinutes))} MINUTE`) },
        deletedAt: null
      } as any,
      order: [['createdAt', 'ASC']]
    } as any)
  }

  /** 带乐观条件的失败标记（where 含预期 status，防并发下覆盖他人状态），返回是否生效 */
  async failStaleAtomically(
    id: string,
    expectedStatus: string,
    patch: { status: string; errorMessage: string; finishedAt: Date }
  ): Promise<boolean> {
    const [affected] = await this.model.update(patch, {
      where: { id, status: expectedStatus, deletedAt: null } as any
    } as any)
    return (affected || 0) > 0
  }

  /** 最近 N 条任务的状态与错误信息（告警连败判定用，新→旧；paranoid 自动滤软删） */
  async listRecentWithErrors(limit = 20): Promise<Array<{ status: string | null; errorMessage: string | null }>> {
    return this.model.findAll({
      attributes: ['status', 'errorMessage'],
      order: [['createdAt', 'DESC']],
      limit,
      raw: true
    } as any)
  }
}
