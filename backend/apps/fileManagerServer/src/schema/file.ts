/**
 * @file 文件实体模型
 * @description 文件管理器的核心数据实体，记录所有被索引的文件元信息。
 *              每个文件有唯一的路径+名称组合，关联文件内容和访问历史。
 * @table files — 文件索引主表
 */
import {
  Column,
  DataType,
  Table,
  HasMany,
} from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';
import FileContent from './fileContent';
import FileAccessHistory from './fileAccessHistory';

@Table({
  tableName: 'files',
  indexes: [
    { fields: ['name'], name: 'idx_files_name' },
    { fields: ['extension'], name: 'idx_files_extension' },
    { fields: ['modified_time'], name: 'idx_files_modified_time' },
    { fields: ['created_at'], name: 'idx_files_created_at' },
    { fields: ['hash'], name: 'idx_files_hash' },
    { fields: ['is_hidden'], name: 'idx_files_is_hidden' }
  ]
})
export default class File extends BaseModelBigInt {
  /** 文件名（含扩展名），最大 255 字符 */
  @Column({
    type: DataType.STRING(255),
    field: 'name',
    allowNull: false,
  })
  declare name: string;

  /** 文件完整路径，最大 1024 字符 */
  @Column({
    type: DataType.STRING(1024),
    field: 'path',
    allowNull: false,
  })
  declare path: string;

  /** 文件扩展名（不含点号），如 "txt"、"jpg" */
  @Column({
    type: DataType.STRING(32),
    field: 'extension',
    allowNull: false,
  })
  declare extension: string;

  /** 文件大小（字节），支持大文件 */
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'size',
    defaultValue: 0,
  })
  declare size: bigint;

  /** 文件系统创建时间 */
  @Column({
    type: DataType.DATE,
    field: 'created_time',
    defaultValue: DataType.NOW,
  })
  declare createdTime: Date;

  /** 文件系统最后修改时间 */
  @Column({
    type: DataType.DATE,
    field: 'modified_time',
    defaultValue: DataType.NOW,
  })
  declare modifiedTime: Date;

  /** 文件最后访问时间 */
  @Column({
    type: DataType.DATE,
    field: 'accessed_time',
    defaultValue: DataType.NOW,
  })
  declare accessedTime: Date;

  /** 文件内容哈希值（SHA/SHA256），用于快速去重 */
  @Column({
    type: DataType.STRING(128),
    field: 'hash',
    defaultValue: '',
  })
  declare hash: string;

  /** 是否为隐藏文件 */
  @Column({
    type: DataType.BOOLEAN,
    field: 'is_hidden',
    defaultValue: false,
  })
  declare isHidden: boolean;

  /** 是否为只读文件 */
  @Column({
    type: DataType.BOOLEAN,
    field: 'is_readonly',
    defaultValue: false,
  })
  declare isReadonly: boolean;

  /** 是否为系统文件 */
  @Column({
    type: DataType.BOOLEAN,
    field: 'is_system',
    defaultValue: false,
  })
  declare isSystem: boolean;

  /** 文件扩展属性（JSON 格式存储） */
  @Column({
    type: DataType.TEXT,
    field: 'attributes',
  })
  declare attributes: string;

  /** 关联的文件内容（一对多） */
  @HasMany(() => FileContent, { foreignKey: 'fileId', onDelete: 'CASCADE' })
  declare contents: FileContent[];

  /** 关联的访问历史记录（一对多） */
  @HasMany(() => FileAccessHistory, { foreignKey: 'fileId', onDelete: 'SET NULL' })
  declare accessHistory: FileAccessHistory[];
}
