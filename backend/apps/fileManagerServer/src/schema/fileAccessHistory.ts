/**
 * @file 文件访问历史模型
 * @description 记录用户对文件的访问行为，包括访问时间和访问类型（打开、预览、编辑等）。
 *              使用 file_path 直接关联文件路径，不再依赖 files 表的自增 ID。
 * @table file_access_history — 文件访问历史表
 */
import {
  Column,
  DataType,
  Table,
} from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

@Table({
  tableName: 'file_access_history',
  indexes: [
    { fields: ['accessed_at'], name: 'idx_access_history_time' },
    { fields: ['path'], name: 'idx_access_history_path' }
  ]
})
export default class FileAccessHistory extends BaseModelBigInt {
  /** 文件完整路径 */
  @Column({
    type: DataType.STRING(1024),
    field: 'path',
    allowNull: false,
  })
  declare path: string

  /** 文件名称 */
  @Column({
    type: DataType.STRING(255),
    field: 'name',
    allowNull: false,
  })
  declare name: string

  /** 访问时间 */
  @Column({
    type: DataType.DATE,
    field: 'accessed_at',
    defaultValue: DataType.NOW,
  })
  declare accessedAt: Date

  /** 访问类型（如 open / preview / edit） */
  @Column({
    type: DataType.STRING(50),
    field: 'access_type',
    allowNull: false,
  })
  declare accessType: string
}
