/**
 * ShareLike model - 分享点赞表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 */

import { Table, Column, DataType, Model } from 'sequelize-typescript'
import BaseModel from '../baseModel'

export interface ShareLikeAttributes {
  id: string
  userId: string
  shareId: string
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'shareLike',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['userId', 'shareId'], name: 'uk_shareLike_userId_shareId', unique: true },
    { fields: ['shareId'], name: 'idx_shareLike_shareId' }
  ]
})
export default class ShareLike extends Model<ShareLikeAttributes> implements ShareLikeAttributes {
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare userId: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare shareId: string

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}