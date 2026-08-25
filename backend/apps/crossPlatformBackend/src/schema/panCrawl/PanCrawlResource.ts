import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface PanCrawlResourceAttributes {
  id: string
  taskId: string
  movieName: string
  source: string | null
  searchQuery: string | null
  movieInfo: string | null
  panUrl: string
  platform: string
  urlHash: string
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'pan_crawl_resource',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['taskId'], name: 'idx_pan_crawl_resource_taskId' },
    { fields: ['platform'], name: 'idx_pan_crawl_resource_platform' },
    { fields: ['urlHash'], name: 'idx_pan_crawl_resource_urlHash' },
    { fields: ['movieName'], name: 'idx_pan_crawl_resource_movieName' }
  ]
})
export default class PanCrawlResource extends Model<PanCrawlResourceAttributes> implements PanCrawlResourceAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare taskId: string

  @Column({ type: DataType.STRING(200), allowNull: false })
  declare movieName: string

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare source: string | null

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare searchQuery: string | null

  @Column({ type: DataType.TEXT, allowNull: true })
  declare movieInfo: string | null

  @Column({ type: DataType.STRING(1000), allowNull: false })
  declare panUrl: string

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare platform: string

  @Column({ type: DataType.CHAR(64), allowNull: false, defaultValue: '' })
  declare urlHash: string

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}
