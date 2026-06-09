import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 计算器历史记录模型
 * @table calculator_history
 */
@Table({
  tableName: 'calculator_history',
  indexes: [
    { fields: ['created_at'], name: 'idx_calculator_history_created_at' }
  ],
})
export default class CalculatorHistory extends BaseModelBigInt {
  /** 计算表达式 */
  @Column({ type: DataType.TEXT, allowNull: false })
  declare expression: string

  /** 计算结果 */
  @Column({ type: DataType.TEXT, allowNull: false })
  declare result: string
}
