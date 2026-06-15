import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 倒计时记录模型
 * @table countdowns
 */
@Table({
  tableName: 'countdowns',
  indexes: [
    { fields: ['created_at'], name: 'idx_countdowns_created_at' }
  ],
})
export default class Countdown extends BaseModelBigInt {
  /** 倒计时标题 */
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare title: string

  /** 目标日期（YYYY-MM-DD，可选） */
  @Column({ type: DataType.STRING(32), allowNull: true })
  declare date: string | null

  /** 目标时间（HH:mm，可选） */
  @Column({ type: DataType.STRING(32), allowNull: true })
  declare time: string | null

  /** 重复方式 */
  @Column({
    type: DataType.ENUM('none', 'daily', 'weekly', 'monthly', 'yearly'),
    allowNull: false,
    defaultValue: 'none'
  })
  declare repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
}
