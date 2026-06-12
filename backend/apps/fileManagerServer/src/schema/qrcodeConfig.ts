import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 二维码配置模型
 * @table qrcode_config
 */
@Table({
  tableName: 'qrcode_config',
})
export default class QrcodeConfig extends BaseModelBigInt {
  /** 基础 URL */
  @Column({ type: DataType.STRING(1024), allowNull: false, defaultValue: 'http://172.19.102.166:8000/#/indexApp' })
  declare base_url: string

  /** 时间 API URL */
  @Column({
    type: DataType.STRING(1024),
    allowNull: false,
    defaultValue: 'http://172.19.102.166:8000/client/system/datetime'
  })
  declare time_api_url: string

  /** 是否追加时间参数 */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  declare append_time: boolean

  /** 二维码尺寸 */
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 256 })
  declare qr_size: number

  /** 纠错级别 */
  @Column({ type: DataType.STRING(16), allowNull: false, defaultValue: 'M' })
  declare error_correction_level: string
}
