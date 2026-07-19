/**
 * ShareFavorite model - 分享收藏表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 */

import { Table, Column, DataType, Model } from 'sequelize-typescript'
import BaseModel from '../baseModel'

export interface ShareFavoriteAttributes {
  id: string
  userId: string
  shareId: string
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'shareFavorite',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['userId', 'shareId'], name: 'uk_shareFavorite_userId_shareId', unique: true },
    { fields: ['shareId'], name: 'idx_shareFavorite_shareId' }
  ]
})
export default class ShareFavorite extends Model<ShareFavoriteAttributes> implements ShareFavoriteAttributes {
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare userId: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare shareId: string

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}