/**
 * ShareTag model - 分享标签表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 */

import { Table, Column, DataType, Model } from 'sequelize-typescript'
import BaseModel from '../baseModel'

export interface ShareTagAttributes {
  id: string
  name: string
  slug: string
  useCount: number
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'shareTag',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['useCount'], name: 'idx_shareTag_useCount', order: 'DESC' }
  ]
})
export default class ShareTag extends Model<ShareTagAttributes> implements ShareTagAttributes {
  declare id: string

  @Column({ type: DataType.STRING(50), allowNull: false })
  declare name: string

  @Column({ type: DataType.STRING(50), allowNull: false, unique: true })
  declare slug: string

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare useCount: number

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}