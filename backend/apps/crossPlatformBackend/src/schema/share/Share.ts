/**
 * Share model - 分享主表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 * 字段定义：PRD v0.1 §3.3.1
 */

import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'
import type { ShareScrapedData } from './ShareScrapedData'

export interface ShareAttributes {
  id: string
  userId: string
  title: string
  url: string
  urlHash: string
  platform: string
  categoryId: string
  description: string | null
  coverImage: string | null
  extractCode: string | null
  scrapedData: ShareScrapedData | null
  status: number
  likeCount: number
  favoriteCount: number
  commentCount: number
  viewCount: number
  reportCount: number
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'share',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['userId'], name: 'idx_share_userId' },
    { fields: ['categoryId'], name: 'idx_share_categoryId' },
    { fields: ['platform'], name: 'idx_share_platform' },
    { fields: ['status', 'createdAt'], name: 'idx_share_status_createdAt' },
    { fields: ['title'], name: 'idx_share_title' },
    { fields: ['urlHash'], name: 'idx_share_urlHash' }
  ]
})
export default class Share extends Model<ShareAttributes> implements ShareAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare userId: string

  @Column({ type: DataType.STRING(200), allowNull: false })
  declare title: string

  @Column({ type: DataType.STRING(500), allowNull: false })
  declare url: string

  /** SHA-256(url) 十六进制，用于应用层查重去重。详见 ENG-002。 */
  @Column({ type: DataType.CHAR(64), allowNull: false, defaultValue: '' })
  declare urlHash: string

  /** 平台枚举：ALIYUN / QUARK / BAIDU / XUNLEI / PAN_115 / LANZOU / PAN_123 / ONEDRIVE / GOOGLE / OTHER */
  @Column({ type: DataType.STRING(20), allowNull: false })
  declare platform: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare categoryId: string

  @Column({ type: DataType.TEXT, allowNull: true })
  declare description: string | null

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare coverImage: string | null

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare extractCode: string | null

  @Column({ type: DataType.JSON, allowNull: true })
  declare scrapedData: ShareScrapedData | null

  /** 0=上架 / 1=已下架 / 2=已删除 */
  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare status: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare likeCount: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare favoriteCount: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare commentCount: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare viewCount: number

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare reportCount: number

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}