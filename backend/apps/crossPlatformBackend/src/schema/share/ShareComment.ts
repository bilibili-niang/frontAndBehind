/**
 * ShareComment model - 分享评论表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 */

import { Table, Column, DataType, Model } from 'sequelize-typescript'
import BaseModel from '../baseModel'

export interface ShareCommentAttributes {
  id: string
  shareId: string
  userId: string
  content: string
  parentId: string | null
  status: number
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'shareComment',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['shareId', 'createdAt'], name: 'idx_shareComment_shareId_createdAt', order: { createdAt: 'DESC' } },
    { fields: ['userId'], name: 'idx_shareComment_userId' },
    { fields: ['parentId'], name: 'idx_shareComment_parentId' }
  ]
})
export default class ShareComment extends Model<ShareCommentAttributes> implements ShareCommentAttributes {
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare shareId: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare userId: string

  @Column({ type: DataType.STRING(1000), allowNull: false })
  declare content: string

  @Column({ type: DataType.CHAR(32), allowNull: true })
  declare parentId: string | null

  /** 0=正常 / 1=已删除 */
  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare status: number

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}