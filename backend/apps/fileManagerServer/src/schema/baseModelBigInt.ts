/**
 * @file 基础 Sequelize 模型
 * @description 使用 BigInt 主键的抽象基类，提供 id、createdAt、updatedAt 通用字段。
 *              所有业务模型均继承自此基类，确保主键和审计字段的一致性。
 * @table 无独立表 — 由子类映射到各自的数据库表
 */
import {
  Column,
  DataType,
  Model,
  PrimaryKey,
  CreatedAt,
  UpdatedAt,
  DeletedAt,
  AutoIncrement,
} from 'sequelize-typescript';

export class BaseModelBigInt extends Model {
  /** 自增主键 (BIGINT UNSIGNED) */
  @PrimaryKey
  @AutoIncrement
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    allowNull: false,
  })
  declare id: bigint;

  /** 记录创建时间（自动填充） */
  @CreatedAt
  @Column({
    type: DataType.DATE,
    comment: '创建时间',
  })
  declare createdAt: Date;

  /** 记录最后更新时间（自动维护） */
  @UpdatedAt
  @Column({
    type: DataType.DATE,
    comment: '更新时间',
  })
  declare updatedAt: Date;

  /** 记录删除时间（软删除，删除时不真正删除） */
  @DeletedAt
  @Column({
    type: DataType.DATE,
    comment: '删除时间',
  })
  declare deletedAt: Date | null;
}

export default BaseModelBigInt;
