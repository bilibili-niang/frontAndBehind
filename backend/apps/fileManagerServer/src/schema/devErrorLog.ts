import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 开发错误日志模型
 * @table dev_error_logs
 */
@Table({
  tableName: 'dev_error_logs',
  indexes: [
    { fields: ['response_status'], name: 'idx_dev_error_logs_status' },
    { fields: ['created_at'], name: 'idx_dev_error_logs_created_at' },
    { fields: ['url'], name: 'idx_dev_error_logs_url' }
  ]
})
export default class DevErrorLog extends BaseModelBigInt {
  /** 请求 URL */
  @Column({ type: DataType.STRING(500), allowNull: false })
  declare url: string

  /** HTTP 方法 */
  @Column({ type: DataType.STRING(16), allowNull: false })
  declare method: string

  /** 请求参数（JSON 字符串） */
  @Column({ type: DataType.TEXT, allowNull: true })
  declare request_params: string | null

  /** 请求体（JSON 字符串） */
  @Column({ type: DataType.TEXT('long'), allowNull: true })
  declare request_body: string | null

  /** 响应状态码 */
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare response_status: number

  /** 响应体（JSON 字符串） */
  @Column({ type: DataType.TEXT('long'), allowNull: true })
  declare response_body: string | null

  /** 错误消息 */
  @Column({ type: DataType.TEXT, allowNull: true })
  declare error_message: string | null
}
