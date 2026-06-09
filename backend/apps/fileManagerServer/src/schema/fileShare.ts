/**
 * @file 文件共享实体模型
 * @description 记录文件共享模块的共享文件和文本记录信息。
 *              支持两种类型：file（文件附件）和 text（纯文本记录）
 * @table file_share
 */
import {
  Column,
  DataType,
  Table,
} from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'file_share',
  timestamps: true,
  indexes: [
    { fields: ['type'], name: 'idx_file_share_type' },
    { fields: ['created_at'], name: 'idx_file_share_created_at' }
  ]
})
export default class FileShare extends BaseModelBigInt {
  /** 原始文件名（含扩展名），最大 255 字符 */
  @Column({
    type: DataType.STRING(255),
    field: 'name',
    allowNull: false,
  })
  declare name: string;

  /** 显示名称（用户可见的名称），最大 255 字符 */
  @Column({
    type: DataType.STRING(255),
    field: 'display_name',
    allowNull: true,
  })
  declare displayName: string;

  /** 记录类型：file（文件附件）或 text（纯文本记录） */
  @Column({
    type: DataType.ENUM('file', 'text'),
    field: 'type',
    allowNull: false,
    defaultValue: 'file',
  })
  declare type: 'file' | 'text';

  /** 文件大小（字节），仅 file 类型有效 */
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'size',
    defaultValue: 0,
  })
  declare size: number;

  /** 文件修改时间（文件系统时间） */
  @Column({
    type: DataType.DATE,
    field: 'modified_time',
    defaultValue: DataType.NOW,
  })
  declare modifiedTime: Date;

  /** 文件扩展名（不含点号），如 "txt"、"jpg" */
  @Column({
    type: DataType.STRING(32),
    field: 'extension',
    allowNull: true,
  })
  declare extension: string;

  /** 文本记录内容，仅 text 类型有效 */
  @Column({
    type: DataType.TEXT,
    field: 'content',
    allowNull: true,
  })
  declare content: string;

  /** 实际文件路径（如果有附件），file 类型时指向共享目录中的文件 */
  @Column({
    type: DataType.STRING(1024),
    field: 'file_path',
    allowNull: true,
  })
  declare filePath: string;
}
