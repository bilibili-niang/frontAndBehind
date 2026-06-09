import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 二维码历史记录模型
 * @table qrcode_history
 */
@Table({
  tableName: 'qrcode_history',
})
export default class QrcodeHistory extends BaseModelBigInt {
  /** 基础 URL */
  @Column({ type: DataType.STRING(1024), allowNull: false })
  declare base_url: string

  /** 时间 API URL */
  @Column({ type: DataType.STRING(1024), allowNull: false, defaultValue: '' })
  declare time_api_url: string

  /** 生成的二维码 URL */
  @Column({ type: DataType.TEXT('long'), allowNull: false })
  declare generated_url: string

  /** 是否追加时间参数 */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare append_time: boolean

  /** 二维码尺寸 */
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 256 })
  declare qr_size: number

  /** 纠错级别 */
  @Column({ type: DataType.STRING(16), allowNull: false, defaultValue: 'M' })
  declare error_correction_level: string
}
