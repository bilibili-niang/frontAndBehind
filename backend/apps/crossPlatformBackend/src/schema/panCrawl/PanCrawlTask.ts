import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface PanCrawlTaskAttributes {
  id: string
  mode: string
  status: string
  keywordLimit: number | null
  pageLimit: number | null
  searchSuffix: string | null
  keywords: string | null
  totalKeywords: number
  processedKeywords: number
  successCount: number
  failCount: number
  panLinkCount: number
  remark: string | null
  errorMessage: string | null
  providerId: string | null  // 新增：使用的搜索提供者ID
  createdBy: string
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
  finishedAt: Date | null
}

@Table({
  tableName: 'pan_crawl_task',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['createdBy'], name: 'idx_pan_crawl_task_createdBy' },
    { fields: ['status', 'createdAt'], name: 'idx_pan_crawl_task_status_createdAt' },
    { fields: ['mode'], name: 'idx_pan_crawl_task_mode' }
  ]
})
export default class PanCrawlTask extends Model<PanCrawlTaskAttributes> implements PanCrawlTaskAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare mode: string

  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'pending' })
  declare status: string

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare keywordLimit: number | null

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare pageLimit: number | null

  @Column({ type: DataType.STRING(200), allowNull: true })
  declare searchSuffix: string | null

  @Column({ type: DataType.TEXT, allowNull: true })
  declare keywords: string | null

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare totalKeywords: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare processedKeywords: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare successCount: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare failCount: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare panLinkCount: number

  @Column({ type: DataType.STRING(200), allowNull: true })
  declare remark: string | null

  @Column({ type: DataType.TEXT, allowNull: true })
  declare errorMessage: string | null

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare providerId: string | null

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare createdBy: string

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null

  @Column({ type: DataType.DATE, allowNull: true })
  declare finishedAt: Date | null
}
