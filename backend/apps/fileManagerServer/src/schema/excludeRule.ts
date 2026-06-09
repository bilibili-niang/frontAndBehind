/**
 * @file 索引排除规则模型
 * @description 定义文件索引时需要跳过的目录/文件模式（类似 .gitignore）。
 *              支持按目录名或通配符模式排除。
 * @table index_exclude_rules — 索引排除规则表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'index_exclude_rules'
})
export default class ExcludeRule extends BaseModelBigInt {
  /** 排除模式（如 "node_modules"、"*.log"） */
  @Column({
    type: DataType.STRING(255),
    field: 'rule_pattern',
    allowNull: false
  })
  declare rulePattern: string;

  /** 排除类型（如 "directory" / "extension"） */
  @Column({
    type: DataType.STRING(50),
    field: 'rule_type',
    allowNull: true
  })
  declare ruleType: string | null;
}
