import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 调试日志模型
 * @table debug_logs
 */
@Table({
  tableName: 'debug_logs',
  indexes: [
    { fields: ['component'], name: 'idx_debug_logs_component' },
    { fields: ['created_at'], name: 'idx_debug_logs_created_at' }
  ]
})
export default class DebugLog extends BaseModelBigInt {
  /** 组件名称 */
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare component: string

  /** 日志消息 */
  @Column({ type: DataType.TEXT, allowNull: false })
  declare message: string

  /** 附加数据（JSON 字符串） */
  @Column({ type: DataType.TEXT('long'), allowNull: true })
  declare data: string | null
}
