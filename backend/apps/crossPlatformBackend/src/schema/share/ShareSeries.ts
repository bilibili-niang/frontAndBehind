/**
 * ShareSeries model - 作品（系列）表
 *
 * 需求：.docs/09-16/资源影片作品三级模型需求.md §7.1
 * 概念：作品 = 影片的集合（如「蜘蛛侠」系列，含各世代影片）。
 * 与 TMDB collection 非一一对应：tmdbCollectionIds 可挂多个合集（D6 自动 1:1 建 + 人工合并），
 * 亦可为纯人工系列（source=manual）。
 */
import { Table, Column, DataType, Model, PrimaryKey, Index } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ShareSeriesAttributes {
  id: string
  name: string
  overview: string | null
  poster: string | null
  backdrop: string | null
  /** 对应的 TMDB 合集 id（可多个：托比+荷兰弟+动画宇宙；自动归组写入，人工可改） */
  tmdbCollectionIds: number[] | null
  /** tmdb=纯 TMDB 合集自动生成 / auto=爬取自动建 / manual=人工创建 */
  source: 'tmdb' | 'auto' | 'manual'
  /** 0=上架 / 1=已下架（空系列列表隐藏） */
  status: number
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'share_series',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['name'], name: 'idx_share_series_name' },
    { fields: ['status'], name: 'idx_share_series_status' }
  ]
})
export default class ShareSeries extends Model<ShareSeriesAttributes> implements ShareSeriesAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  /** 站内名（可编辑，如「蜘蛛侠」） */
  @Column({ type: DataType.STRING(120), allowNull: false })
  declare name: string

  @Column({ type: DataType.STRING(2000), allowNull: true })
  declare overview: string | null

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare poster: string | null

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare backdrop: string | null

  @Column({ type: DataType.JSON, allowNull: true })
  declare tmdbCollectionIds: number[] | null

  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'tmdb' })
  declare source: 'tmdb' | 'auto' | 'manual'

  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare status: number

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}
