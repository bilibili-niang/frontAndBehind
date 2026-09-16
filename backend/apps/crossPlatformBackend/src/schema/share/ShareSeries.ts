/**
 * ShareSeries model - 作品（系列）表
 *
 * 需求：.docs/09-16/资源影片作品三级模型需求.md §7.1
 * P4 语义修订（.docs/09-16/P4TMDBMetadata退役与collection语义修订.md §1）：
 * 一部作品（用户视角）= 一个 TMDB collection = 一行 share_series（1:1，非 1:N）。
 * collectionId 为单值 INT；collectionName 冗余展示，避免联表拉 TMDB。
 * 亦可为纯人工系列（source=manual，collectionId 留空）。
 */
import { Table, Column, DataType, Model, PrimaryKey, Index } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ShareSeriesAttributes {
  id: string
  name: string
  overview: string | null
  poster: string | null
  backdrop: string | null
  /** 对应的 TMDB 合集 id（单值，1:1；自动归组写入，人工可改；人工系列留空） */
  collectionId: number | null
  /** TMDB 合集名冗余展示字段（与 collectionId 同源） */
  collectionName: string | null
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
    { fields: ['status'], name: 'idx_share_series_status' },
    { fields: ['collectionId'], name: 'idx_share_series_collectionId' }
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

  /** TMDB collection id（单值 1:1；标准 INT 足够，TMDB id 当前 < 10^7） */
  @Column({ type: DataType.INTEGER, allowNull: true, comment: 'TMDB 合集 id（1:1）' })
  declare collectionId: number | null

  @Column({ type: DataType.STRING(200), allowNull: true, comment: 'TMDB 合集名冗余展示' })
  declare collectionName: string | null

  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'tmdb' })
  declare source: 'tmdb' | 'auto' | 'manual'

  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare status: number

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}
