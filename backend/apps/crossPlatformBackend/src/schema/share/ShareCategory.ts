/**
 * ShareCategory model - 分享分类表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 * 字段定义：PRD v0.1 §3.3.2 + DB 迁移初稿 §2.2
 */

import { Table, Column, DataType, Index, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ShareCategoryAttributes {
  id: string
  name: string
  slug: string
  icon: string
  order: number
  description: string | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'shareCategory',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['order'], name: 'idx_shareCategory_order' },
    { fields: ['slug'], unique: true, name: 'shareCategory_slug_unique' }
  ]
})
export default class ShareCategory extends Model<ShareCategoryAttributes> implements ShareCategoryAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.STRING(50), allowNull: false })
  declare name: string

  @Column({ type: DataType.STRING(50), allowNull: false })
  declare slug: string

  @Column({ type: DataType.STRING(100), allowNull: false })
  declare icon: string

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  declare order: number

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare description: string | null

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}