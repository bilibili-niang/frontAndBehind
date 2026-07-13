/**
 * @file 文件元数据模型
 * @description 存储 Everything 无法提供的文件信息，目前仅存储 MD5 哈希值。
 *              使用 file_path 作为唯一标识，不再依赖 files 表的自增 ID。
 * @table file_metadata — 文件元数据缓存表
 */
import {
  Column,
  DataType,
  Table,
} from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

@Table({
  tableName: 'file_metadata',
  indexes: [
    { fields: ['file_path'], unique: true, name: 'idx_file_metadata_path' },
    { fields: ['extension'], name: 'idx_file_metadata_extension' },
    { fields: ['hash'], name: 'idx_file_metadata_hash' }
  ]
})
export default class FileMetadata extends BaseModelBigInt {
  /** 完整文件路径（如 D:\Videos\test.mp4） */
  @Column({
    type: DataType.STRING(1024),
    field: 'file_path',
    allowNull: false,
  })
  declare filePath: string

  /** 文件名 */
  @Column({
    type: DataType.STRING(255),
    field: 'file_name',
    allowNull: false,
  })
  declare fileName: string

  /** 文件扩展名（不含点号） */
  @Column({
    type: DataType.STRING(32),
    field: 'extension',
    allowNull: false,
  })
  declare extension: string

  /** MD5 哈希值 */
  @Column({
    type: DataType.STRING(128),
    field: 'hash',
    defaultValue: '',
  })
  declare hash: string

  /** 哈希计算时间 */
  @Column({
    type: DataType.DATE,
    field: 'hash_calculated_at',
    allowNull: true,
  })
  declare hashCalculatedAt: Date | null
}
