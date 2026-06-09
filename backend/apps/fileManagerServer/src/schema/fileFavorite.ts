/**
 * @file 文件收藏模型
 * @description 记录用户收藏的文件，支持添加备注。文件删除时同步删除收藏（CASCADE）。
 * @table file_favorites — 文件收藏表
 */
import {
  Column,
  DataType,
  Table,
  BelongsTo,
  ForeignKey,
} from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';
import File from './file';

@Table({
  tableName: 'file_favorites',
  indexes: [
    { fields: ['file_id'], name: 'idx_file_favorites_file_id' },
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
  declare type: 'folder' | 'search' | 'file';

  /** 显示名称 */
  @Column({
    type: DataType.STRING(255),
    allowNull: false
  })
  declare name: string;

  /** 文件夹路径（type=folder 时使用） */
  @Column({
    type: DataType.STRING(1024),
    allowNull: true
  })
  declare path: string | null;

  /** 搜索查询（type=search 时使用） */
  @Column({
    type: DataType.TEXT,
    allowNull: true
  })
  declare query: string | null;

  /** 图标名称 */
  @Column({
    type: DataType.STRING(64),
    allowNull: false,
    defaultValue: 'folder'
  })
  declare icon: string;

  /** 图标颜色 */
  @Column({
    type: DataType.STRING(32),
    allowNull: false,
    defaultValue: '#1976D2'
  })
  declare color: string;

  /** 排序权重 */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0
  })
  declare sortOrder: number;

  /** 关联的文件 ID（仅 type=file 时必填） */
  @ForeignKey(() => File)
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'file_id',
    allowNull: true,
  })
  declare fileId: bigint | null;

  /** 收藏备注 */
  @Column({
    type: DataType.STRING(255),
    field: 'note',
    allowNull: true,
  })
  declare note: string | null;

  /** 关联的文件实体 */
  @BelongsTo(() => File, { foreignKey: 'fileId' })
  declare file: File;
}
