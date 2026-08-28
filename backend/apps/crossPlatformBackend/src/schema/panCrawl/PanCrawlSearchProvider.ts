import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface PanCrawlSearchProviderAttributes {
  id: string
  name: string
  type: string
  config: string
  isEnabled: boolean
  isDefault: boolean
  isBuiltIn: boolean
  priority: number
  createdAt: Date
  updatedAt: Date
}

/**
 * 网盘爬取搜索接口配置表
 *
 * 每条记录对应一个搜索引擎 Provider（如 DuckDuckGo、SerpAPI、Bing、Uapi 等）。
 * 从 cron_config 表的 JSON blob 拆分为独立行，支持独立 CRUD 和索引查询。
 */
@Table({
  tableName: 'pan_crawl_search_provider',
  timestamps: true,
  indexes: [
    { fields: ['type'], name: 'idx_pcspr_type' },
    { fields: ['isDefault'], name: 'idx_pcspr_isDefault' }
  ]
})
export default class PanCrawlSearchProvider extends Model<PanCrawlSearchProviderAttributes> implements PanCrawlSearchProviderAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.STRING(100), allowNull: false })
  declare name: string

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare type: string

  @Column({ type: DataType.JSON, allowNull: false })
  declare config: string

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  declare isEnabled: boolean

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare isDefault: boolean

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare isBuiltIn: boolean

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 99 })
  declare priority: number

  declare createdAt: Date
  declare updatedAt: Date
}
