/**
 * @file 文件访问历史模型
 * @description 记录用户对文件的访问行为，包括访问时间和访问类型（打开、预览、编辑等）。
 *              文件被删除时保留历史记录（SET NULL）。
 * @table file_access_history — 文件访问历史表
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
  tableName: 'file_access_history',
  indexes: [
    { fields: ['file_id'], name: 'idx_file_access_history_file_id' },
    { fields: ['accessed_at'], name: 'idx_access_history_time' },
    { fields: ['path'], name: 'idx_access_history_path' }
  ]
})
export default class FileAccessHistory extends BaseModelBigInt {
  /** 关联的文件 ID（可为空，文件删除后保留记录） */
  @ForeignKey(() => File)
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'file_id',
    allowNull: true,
  })
  declare fileId: bigint | null;

  /** 文件路径 */
  @Column({
    type: DataType.STRING(500),
    field: 'path',
    allowNull: false,
  })
  declare path: string;

  /** 文件名称 */
  @Column({
    type: DataType.STRING(500),
    field: 'name',
    allowNull: false,
  })
  declare name: string;

  /** 访问时间 */
  @Column({
    type: DataType.DATE,
    field: 'accessed_at',
    defaultValue: DataType.NOW,
  })
  declare accessedAt: Date;

  /** 访问类型（如 open / preview / edit） */
  @Column({
    type: DataType.STRING(50),
    field: 'access_type',
    allowNull: false,
  })
  declare accessType: string;

  /** 关联的文件实体 */
  @BelongsTo(() => File, { foreignKey: 'fileId' })
  declare file: File | null;
}
