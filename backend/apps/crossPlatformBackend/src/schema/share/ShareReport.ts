/**
 * ShareReport model - 分享举报表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 */

import { Table, Column, DataType, Model } from 'sequelize-typescript'
import BaseModel from '../baseModel'

export interface ShareReportAttributes {
  id: string
  shareId: string
  userId: string
  reason: number
  description: string | null
  status: number
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'shareReport',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['shareId'], name: 'idx_shareReport_shareId' },
    { fields: ['status', 'createdAt'], name: 'idx_shareReport_status_createdAt', order: { createdAt: 'DESC' } }
  ]
})
export default class ShareReport extends Model<ShareReportAttributes> implements ShareReportAttributes {
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare shareId: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare userId: string

  /** 0=色情 / 1=广告 / 2=侵权 / 3=其他 */
  @Column({ type: DataType.TINYINT, allowNull: false })
  declare reason: number

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare description: string | null

  /** 0=待处理 / 1=已处理 / 2=已忽略 */
  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare status: number

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}