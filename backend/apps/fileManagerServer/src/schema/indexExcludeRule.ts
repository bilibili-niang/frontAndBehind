import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * 索引排除规则模型
 * @table index_exclude_rules
 */
@Table({
  tableName: 'index_exclude_rules',
  indexes: [
    { unique: true, fields: ['pattern', 'rule_type'], name: 'uk_exclude_pattern_type' },
    { fields: ['rule_type'], name: 'idx_exclude_rules_type' },
    { fields: ['is_enabled'], name: 'idx_exclude_rules_enabled' },
  ],
})
export default class IndexExcludeRule extends BaseModelBigInt {
  /** 规则类型：directory=目录路径，path_pattern=路径模式 */
  @Column({ type: DataType.ENUM('directory', 'path_pattern'), allowNull: false, defaultValue: 'directory' })
  declare rule_type: 'directory' | 'path_pattern'

  /** 匹配模式（目录路径或正则模式字符串） */
  @Column({ type: DataType.STRING(512), allowNull: false })
  declare pattern: string

  /** 规则描述 */
  @Column({ type: DataType.STRING(255), allowNull: false, defaultValue: '' })
  declare description: string

  /** 是否为正则表达式 */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare is_regex: boolean

  /** 是否启用 */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  declare is_enabled: boolean

  /** 优先级（数值越大越优先） */
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  declare priority: number
}
