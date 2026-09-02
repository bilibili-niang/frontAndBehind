import { BaseRepository } from './BaseRepository'
import AppLog, { type AppLogAttributes } from '@/schema/log/AppLog'

const MB = 1024 * 1024

/**
 * 应用日志 Repository
 *
 * - bulkCreate：供 log4js DB appender 批量 flush 使用
 * - getSizeMB / cleanToSize：供 dataClean 定时任务按表大小清理使用
 */
export default class AppLogRepository extends BaseRepository<AppLog> {
  constructor() {
    super(AppLog)
  }

  /** 查询 app_log 表当前占用大小（data_length + index_length，单位 MB） */
  async getSizeMB(): Promise<number> {
    const [rows] = await (this.model.sequelize as any).query(
      `SELECT (data_length + index_length) AS sizeBytes
       FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name = 'app_log'`
    )
    const sizeBytes = Number((rows as any[])?.[0]?.sizeBytes || 0)
    return sizeBytes / MB
  }

  /**
   * 分批删除最旧日志，直到表降到目标大小以下
   * @param targetMB 目标大小（MB）
   * @param batchSize 每批删除行数（小批量避免长事务锁表）
   * @returns 累计删除行数
   */
  async cleanToSize(targetMB: number, batchSize = 5000): Promise<number> {
    let totalDeleted = 0
    // 上限 200 批（100 万行），防异常情况下的无限循环
    for (let i = 0; i < 200; i++) {
      const size = await this.getSizeMB()
      if (size <= targetMB) break

      const deleted = await (this.model.sequelize as any).query(
        `DELETE FROM app_log WHERE createdAt IN (
           SELECT createdAt FROM (
             SELECT createdAt FROM app_log ORDER BY createdAt ASC LIMIT ${batchSize}
           ) AS oldest
         )`
      )
      const affected = Number((deleted as any)?.[0]?.affectedRows || 0)
      totalDeleted += affected
      if (affected === 0) break
    }
    return totalDeleted
  }

  /** 批量写入（DB appender flush 专用） */
  async bulkWrite(rows: Array<Pick<AppLogAttributes, 'level' | 'category' | 'message' | 'context'>>): Promise<void> {
    await this.model.bulkCreate(rows as any)
  }
}
