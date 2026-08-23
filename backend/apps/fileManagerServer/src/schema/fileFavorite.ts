/**
 * @file 文件收藏模型
 * @description 记录用户收藏的文件/文件夹/搜索，支持添加备注。
 *              file_id 为可选字段，type=file 时使用 path 字段替代。
 * @table file_favorites — 文件收藏表
 */
import {
  Column,
  DataType,
  Table,
} from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

@Table({
  tableName: 'file_favorites',
  indexes: [
    { fields: ['type'], name: 'idx_favorites_type' },
    { fields: ['created_at'], name: 'idx_favorites_created' },
    { fields: ['sort_order'], name: 'idx_favorites_sort_order' }
  ]
})
export default class FileFavorite extends BaseModelBigInt {
  /** 收藏类型 */
  @Column({
    type: DataType.ENUM('folder', 'search', 'file'),
    allowNull: false
  })
  declare type: 'folder' | 'search' | 'file'

  /** 显示名称 */
  @Column({
    type: DataType.STRING(255),
    allowNull: false
  })
  declare name: string

  /** 文件夹路径（type=folder 时使用）或文件路径（type=file 时使用） */
  @Column({
    type: DataType.STRING(1024),
    allowNull: true
  })
  declare path: string | null

  /** 搜索查询（type=search 时使用） */
  @Column({
    type: DataType.TEXT,
    allowNull: true
  })
  declare query: string | null

  /** 图标名称 */
  @Column({
    type: DataType.STRING(64),
    allowNull: false,
    defaultValue: 'folder'
  })
  declare icon: string

  /** 图标颜色 */
  @Column({
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: '#1976D2'
  })
  declare color: string

  /** 排序权重 */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0
  })
  declare sortOrder: number

  /** 收藏备注 */
  @Column({
    type: DataType.STRING(255),
    field: 'note',
    allowNull: true,
  })
  declare note: string | null
}
