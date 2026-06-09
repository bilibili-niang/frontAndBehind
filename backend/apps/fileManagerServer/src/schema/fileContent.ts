/**
 * @file 文件内容模型
 * @description 存储文件的文本内容和索引状态。每个 File 最多关联一条 FileContent 记录，
 *              仅对可读文本文件进行内容提取和索引。
 * @table file_contents — 文件内容表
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
  tableName: 'file_contents',
  indexes: [
    { fields: ['file_id'], name: 'idx_file_contents_file_id' },
    { fields: ['is_indexed'], name: 'idx_file_contents_is_indexed' }
  ]
})
export default class FileContent extends BaseModelBigInt {
  /** 关联的文件 ID */
  @ForeignKey(() => File)
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'file_id',
    allowNull: false,
  })
  declare fileId: bigint;

  /** 文件提取的文本内容（LONGTEXT） */
  @Column({
    type: DataType.TEXT('long'),
    field: 'content',
  })
  declare content: string;

  /** 是否已完成内容索引 */
  @Column({
    type: DataType.BOOLEAN,
    field: 'is_indexed',
    defaultValue: false,
  })
  declare isIndexed: boolean;

  /** 关联的文件实体 */
  @BelongsTo(() => File, { foreignKey: 'fileId' })
  declare file: File;
}
